import type {
  ExtensionRuntimeApi,
  PlatformPort,
} from '@/common/platform/ExtensionRuntimeApi'
import type { I18nApi } from '@/common/platform/I18nApi'
import type { NetRequestApi } from '@/common/platform/NetRequestApi'
import type {
  ContentScriptPlatform,
  Platform,
} from '@/common/platform/platform'
import type {
  StorageAreaApi,
  StorageAreasApi,
  StorageKeys,
} from '@/common/platform/StorageAreasApi'
import type { TabUpdatedListener } from '@/common/platform/TabsApi'
import { type ContextRole, NoReceiverError, StandaloneBus } from './bus'
import { createFakeEvent, type FakeEvent } from './fakeEvent'
import { getStandaloneStorageArea } from './standaloneStorage'

const STANDALONE_TAB_ID = 1
const STANDALONE_WINDOW_ID = 1
const STANDALONE_EXTENSION_ID = 'danmaku-anywhere-standalone'
const STORAGE_AREAS = ['local', 'sync', 'session'] as const
type StorageAreaName = (typeof STORAGE_AREAS)[number]

type MessageListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void
) => boolean | undefined | void

interface StorageCall {
  area: StorageAreaName
  method: 'get' | 'set' | 'remove' | 'clear'
  args: unknown[]
}

interface TabsCall {
  op: 'executeScript' | 'reload' | 'create'
  func?: string
  args?: unknown[]
  url?: string
}

interface MessageEnvelope {
  message: unknown
  sender: chrome.runtime.MessageSender
  frameId?: number
}

type PortMessageListener = Parameters<
  PlatformPort['onMessage']['addListener']
>[0]

interface ShimPort extends PlatformPort {
  readonly onMessage: FakeEvent<PortMessageListener>
  readonly onDisconnect: FakeEvent<(port: PlatformPort) => void>
}

interface PortEnvelope {
  portId: string
  name?: string
  message?: unknown
}

interface ShimOptions {
  role: ContextRole
  sessionId: string
  tabUrl: string
  manifest: chrome.runtime.ManifestV3
}

function dispatchMessage(
  event: FakeEvent<MessageListener>,
  envelope: MessageEnvelope
): Promise<unknown> {
  const listeners = event.listeners()
  if (listeners.length === 0) {
    return Promise.reject(new NoReceiverError())
  }
  return new Promise((resolve) => {
    let responded = false
    let waiting = false
    const sendResponse = (response?: unknown) => {
      if (responded) {
        return
      }
      responded = true
      resolve(response)
    }
    for (const listener of listeners) {
      if (listener(envelope.message, envelope.sender, sendResponse) === true) {
        waiting = true
      }
    }
    if (!waiting && !responded) {
      resolve(undefined)
    }
  })
}

function runSerializedFunction(source: string, args: unknown[]): unknown {
  // chrome.scripting.executeScript has the same rule: the function is
  // serialized and must not close over anything.
  const fn = new Function(`return (${source})`)() as (
    ...args: unknown[]
  ) => unknown
  return fn(...args)
}

interface ChromeShim {
  bus: StandaloneBus
  // The page calls this when it navigates without a reload, which a real tab
  // reports on its own.
  setTabUrl: (url: string) => void
  lifecycle: {
    onInstalled: FakeEvent<(details: chrome.runtime.InstalledDetails) => void>
    onStartup: FakeEvent<() => void>
  }
  platform: Platform | ContentScriptPlatform
}

// The preview has no browser windows or other tabs to drive, so the scraper's
// tab and window calls fail instead of pretending to succeed.
function unavailable(name: string) {
  return async (): Promise<never> => {
    throw new Error(`${name} is not available in the standalone preview`)
  }
}

export function createChromeShim(
  options: ShimOptions & { role: 'content' }
): ChromeShim & { platform: ContentScriptPlatform }
export function createChromeShim(
  options: ShimOptions & { role: Exclude<ContextRole, 'content'> }
): ChromeShim & { platform: Platform }
export function createChromeShim(options: ShimOptions): ChromeShim
export function createChromeShim(options: ShimOptions): ChromeShim {
  const { role, sessionId, tabUrl, manifest } = options
  const bus = new StandaloneBus(role, sessionId)
  const onMessage = createFakeEvent<MessageListener>()
  const onStorageChanged =
    createFakeEvent<
      (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string
      ) => void
    >()

  const tab: chrome.tabs.Tab = {
    id: STANDALONE_TAB_ID,
    index: 0,
    windowId: STANDALONE_WINDOW_ID,
    url: tabUrl,
    active: true,
    highlighted: true,
    pinned: false,
    incognito: false,
    selected: true,
    discarded: false,
    autoDiscardable: true,
    groupId: -1,
    frozen: false,
    lastAccessed: Date.now(),
  }

  const onTabUpdated = createFakeEvent<TabUpdatedListener>()

  function applyTabUrl(url: string) {
    if (tab.url === url) {
      return
    }
    tab.url = url
    void onTabUpdated.dispatch(tab.id ?? STANDALONE_TAB_ID, { url }, tab)
  }

  function setTabUrl(url: string) {
    applyTabUrl(url)
    bus.emit('tabUpdated', { url })
  }

  bus.on('tabUpdated', (payload) => {
    applyTabUrl((payload as { url: string }).url)
  })

  const origin = new URL(tabUrl).origin
  const getURL = (path: string) =>
    new URL(path.replace(/^\//, ''), `${origin}/`).href

  function senderFor(from: ContextRole): chrome.runtime.MessageSender {
    if (from === 'content') {
      return {
        id: STANDALONE_EXTENSION_ID,
        tab,
        frameId: 0,
        url: tab.url,
        origin,
      }
    }
    return {
      id: STANDALONE_EXTENSION_ID,
      url: getURL('standalone-popup.html'),
      origin,
    }
  }

  bus.handle('message', (payload, from) => {
    const envelope = payload as MessageEnvelope
    return dispatchMessage(onMessage, {
      ...envelope,
      sender: envelope.sender ?? senderFor(from),
    })
  })

  const storage = createStorage(role, bus, onStorageChanged)

  // A runtime port is one id shared by its two ends, one in each context, so
  // a context acts only on the ids it holds.
  const onConnect = createFakeEvent<(port: PlatformPort) => void>()
  const ports = new Map<string, ShimPort>()

  function openPort(
    portId: string,
    name: string,
    sender?: chrome.runtime.MessageSender
  ): ShimPort {
    const port: ShimPort = {
      name,
      sender,
      postMessage: (message) => {
        if (!ports.has(portId)) {
          throw new Error('Attempting to use a disconnected port object')
        }
        bus.emit('portMessage', { portId, message })
      },
      disconnect: () => {
        if (ports.delete(portId)) {
          bus.emit('portDisconnect', { portId })
        }
      },
      onMessage: createFakeEvent(),
      onDisconnect: createFakeEvent(),
    }
    ports.set(portId, port)
    return port
  }

  function closePort(portId: string) {
    const port = ports.get(portId)
    if (port && ports.delete(portId)) {
      void port.onDisconnect.dispatch(port)
    }
  }

  bus.on('portMessage', (payload) => {
    const { portId, message } = payload as PortEnvelope
    const port = ports.get(portId)
    if (port) {
      void port.onMessage.dispatch(message, port)
    }
  })
  bus.on('portDisconnect', (payload) => {
    closePort((payload as PortEnvelope).portId)
  })
  if (role === 'background') {
    bus.on('portConnect', (payload, from) => {
      const { portId, name = '' } = payload as PortEnvelope
      const port = openPort(portId, name, senderFor(from))
      if (!onConnect.hasListeners()) {
        port.disconnect()
        return
      }
      void onConnect.dispatch(port)
    })
  }

  if (role === 'content') {
    bus.handle('tabs', async (payload) => {
      const call = payload as TabsCall
      if (call.op === 'executeScript' && call.func) {
        return [
          {
            frameId: 0,
            result: await runSerializedFunction(call.func, call.args ?? []),
          },
        ]
      }
      if (call.op === 'reload') {
        location.reload()
        return undefined
      }
      return undefined
    })
  }

  async function sendRuntimeMessage(message: unknown) {
    if (role === 'background') {
      // Extension pages are the only other receivers of runtime messages
      // sent from the background.
      return bus.request('popup', 'message', { message }, 2_000)
    }
    return bus.request('background', 'message', { message })
  }

  async function tabsCall(call: TabsCall) {
    if (call.op === 'create') {
      // The background opens tabs on install and for release notes, which a
      // worker cannot do and a preview does not want.
      if (role === 'popup' && call.url) {
        window.open(call.url, '_blank', 'noopener')
      }
      return undefined
    }
    if (role === 'content') {
      return undefined
    }
    return bus.request('content', 'tabs', call)
  }

  const onInstalled =
    createFakeEvent<(details: chrome.runtime.InstalledDetails) => void>()
  const onStartup = createFakeEvent<() => void>()

  const runtime: ExtensionRuntimeApi = {
    id: STANDALONE_EXTENSION_ID,
    lastError: undefined,
    getURL,
    getManifest: () => manifest,
    getPlatformInfo: async () => ({
      os: navigator.userAgent.includes('Mac') ? 'mac' : 'linux',
      arch: 'x86-64',
      nacl_arch: 'x86-64',
    }),
    sendMessage: sendRuntimeMessage,
    onMessage,
    onMessageExternal: createFakeEvent(),
    onConnect,
    onInstalled,
    onStartup,
    connect: ({ name = '' } = {}) => {
      const portId = crypto.randomUUID()
      const port = openPort(portId, name)
      if (role === 'background') {
        // No other extension page listens for the background's ports here.
        setTimeout(() => closePort(portId))
      } else {
        bus.emit('portConnect', { portId, name })
      }
      return port
    },
    reload: () => {
      if (role !== 'background') {
        location.reload()
      }
    },
  }

  const tabs = {
    query: async () => [tab],
    get: async () => tab,
    getCurrent: async () => (role === 'content' ? tab : undefined),
    sendMessage: async (
      _tabId: number,
      message: unknown,
      sendOptions?: { frameId?: number }
    ) => {
      if (role === 'content') {
        throw new NoReceiverError()
      }
      return bus.request('content', 'message', {
        message,
        sender: { id: STANDALONE_EXTENSION_ID, origin },
        frameId: sendOptions?.frameId,
      })
    },
    reload: async () => {
      await tabsCall({ op: 'reload' })
    },
    create: async ({ url }: { url?: string }) => {
      await tabsCall({ op: 'create', url })
      return tab
    },
    update: unavailable('tabs.update'),
    remove: unavailable('tabs.remove'),
    onUpdated: onTabUpdated,
    onActivated: createFakeEvent(),
    onRemoved: createFakeEvent(),
  }

  const scripting = {
    executeScript: async <Args extends unknown[], Result>(
      injection: chrome.scripting.ScriptInjection<Args, Result>
    ) => {
      if (!injection.func) {
        return []
      }
      const results = await tabsCall({
        op: 'executeScript',
        func: injection.func.toString(),
        args: 'args' in injection ? injection.args : [],
      })
      return results as chrome.scripting.InjectionResult<Awaited<Result>>[]
    },
    registerContentScripts: async () => undefined,
    updateContentScripts: async () => undefined,
    unregisterContentScripts: async () => undefined,
    getRegisteredContentScripts: async () => [],
  }

  const alarmsById = new Map<string, chrome.alarms.Alarm>()
  const alarms = {
    create: async (name: string, info: chrome.alarms.AlarmCreateInfo) => {
      alarmsById.set(name, {
        name,
        scheduledTime: info.when ?? Date.now(),
        periodInMinutes: info.periodInMinutes,
        persistAcrossSessions: false,
      })
    },
    get: async (name: string) => alarmsById.get(name),
    getAll: async () => [...alarmsById.values()],
    clear: async (name: string) => alarmsById.delete(name),
    clearAll: async () => {
      alarmsById.clear()
      return true
    },
    onAlarm: createFakeEvent(),
  }

  const declarativeNetRequest: NetRequestApi = {
    getSessionRules: async () => [],
    getEnabledRulesets: async () => [],
    updateSessionRules: async () => undefined,
    updateDynamicRules: async () => undefined,
  }

  const storageAreas: StorageAreasApi = storage
  const i18n: I18nApi = { getMessage: (key: string) => key }
  const lifecycle = { onInstalled, onStartup }

  if (role === 'content') {
    return {
      bus,
      lifecycle,
      setTabUrl,
      platform: { runtime, storage: storageAreas, i18n },
    }
  }

  const extensionPlatform: Platform = {
    runtime,
    storage: storageAreas,
    i18n,
    tabs,
    scripting,
    alarms,
    declarativeNetRequest,
    windows: {
      create: unavailable('windows.create'),
      remove: unavailable('windows.remove'),
      onFocusChanged: createFakeEvent(),
    },
    action: {
      setIcon: async () => undefined,
      setBadgeText: async () => undefined,
      setBadgeBackgroundColor: async () => undefined,
    },
    contextMenus: {
      create: () => undefined,
      remove: async () => undefined,
      onClicked: createFakeEvent(),
    },
    webNavigation: {
      onCompleted: createFakeEvent(),
      onErrorOccurred: createFakeEvent(),
    },
    webRequest: {
      onSendHeaders: createFakeEvent(),
      onResponseStarted: createFakeEvent(),
      onHeadersReceived: createFakeEvent(),
    },
    permissions: { contains: async () => true },
    management: {
      getSelf: async () => ({
        id: STANDALONE_EXTENSION_ID,
        name: manifest.name,
        shortName: manifest.name,
        description: manifest.description ?? '',
        version: manifest.version,
        enabled: true,
        mayDisable: true,
        installType: 'development',
        type: 'extension',
        offlineEnabled: false,
        optionsUrl: '',
        isApp: false,
        permissions: [],
        hostPermissions: [],
      }),
    },
    fontSettings: { getFontList: async () => [] },
  }

  return { bus, lifecycle, setTabUrl, platform: extensionPlatform }
}

function byArea(
  make: (area: StorageAreaName) => StorageAreaApi
): StorageAreasApi {
  return { local: make('local'), sync: make('sync'), session: make('session') }
}

function createStorage(
  role: ContextRole,
  bus: StandaloneBus,
  onStorageChanged: FakeEvent<
    (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string
    ) => void
  >
): StorageAreasApi {
  // The page owns storage through localStorage, which workers cannot reach,
  // so the background forwards its calls to the page.
  if (role !== 'background') {
    const areas = byArea((area) => {
      const storageArea = getStandaloneStorageArea(area)
      storageArea.onChanged.addListener((changes) => {
        onStorageChanged.dispatch(changes, area)
        if (role === 'content') {
          bus.emit('storageChanged', { area, changes })
        }
      })
      return storageArea
    })
    if (role === 'content') {
      bus.handle('storage', async (payload) => {
        const call = payload as StorageCall
        const area = areas[call.area]
        switch (call.method) {
          case 'get':
            return area.get(call.args[0] as StorageKeys)
          case 'set':
            return area.set(call.args[0] as Record<string, unknown>)
          case 'remove':
            return area.remove(call.args[0] as string | string[])
          case 'clear':
            return area.clear()
        }
      })
    }
    return areas
  }

  return byArea((area) => {
    const onChanged =
      createFakeEvent<
        (changes: Record<string, chrome.storage.StorageChange>) => void
      >()
    bus.on('storageChanged', (payload) => {
      const { area: changedArea, changes } = payload as {
        area: StorageAreaName
        changes: Record<string, chrome.storage.StorageChange>
      }
      if (changedArea !== area) {
        return
      }
      onChanged.dispatch(changes)
      onStorageChanged.dispatch(changes, area)
    })
    const call = (method: StorageCall['method'], args: unknown[]) =>
      bus.request('content', 'storage', { area, method, args })
    return {
      get: async (keys) =>
        (await call('get', [keys])) as Record<string, unknown>,
      set: async (items) => {
        await call('set', [items])
      },
      remove: async (keys) => {
        await call('remove', [keys])
      },
      clear: async () => {
        await call('clear', [])
      },
      onChanged,
    }
  })
}
