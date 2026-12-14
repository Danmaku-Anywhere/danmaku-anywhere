import { type ContextRole, NoReceiverError, StandaloneBus } from './bus'
import { createFakeEvent, type FakeEvent } from './fakeEvent'
import { getStandaloneStorageArea } from './standaloneStorage'

const STANDALONE_TAB_ID = 1
const STANDALONE_WINDOW_ID = 1
const STANDALONE_EXTENSION_ID = 'danmaku-anywhere-standalone'
const STORAGE_AREAS = ['local', 'sync', 'session'] as const
type StorageAreaName = (typeof STORAGE_AREAS)[number]
const NOOP_NAMESPACES = new Set([
  'action',
  'contextMenus',
  'webNavigation',
  'webRequest',
  'windows',
])

type MessageListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void
) => boolean | undefined | void

interface StorageCall {
  area: StorageAreaName
  method: 'get' | 'set' | 'remove' | 'clear' | 'getKeys' | 'getBytesInUse'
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

// Anything the shim does not implement resolves to undefined and has no-op
// events, so background setup that only registers listeners or rules runs.
function createNoopNamespace(path: string): unknown {
  const target = () => Promise.resolve(undefined)
  return new Proxy(target, {
    get(_, key) {
      if (typeof key !== 'string') {
        return undefined
      }
      if (key === 'then') {
        return undefined
      }
      if (key.startsWith('on')) {
        return createFakeEvent()
      }
      return createNoopNamespace(`${path}.${key}`)
    },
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
  lifecycle: {
    onInstalled: FakeEvent<(details: chrome.runtime.InstalledDetails) => void>
    onStartup: FakeEvent<() => void>
  }
  // Only the parts of the API the extension calls are real; the type is
  // Chrome's so callers can use the shim wherever chrome is expected.
  chrome: typeof chrome
}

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

  const origin = new URL(tabUrl).origin
  const getURL = (path: string) =>
    new URL(path.replace(/^\//, ''), `${origin}/`).href

  function senderFor(from: ContextRole): chrome.runtime.MessageSender {
    if (from === 'content') {
      return {
        id: STANDALONE_EXTENSION_ID,
        tab,
        frameId: 0,
        url: tabUrl,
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

  const runtime = {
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
    onConnect: createFakeEvent(),
    onInstalled,
    onStartup,
    connect: () => ({
      name: '',
      postMessage: () => undefined,
      disconnect: () => undefined,
      onMessage: createFakeEvent(),
      onDisconnect: createFakeEvent(),
    }),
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
    reload: async () => tabsCall({ op: 'reload' }),
    create: async ({ url }: { url?: string }) =>
      tabsCall({ op: 'create', url }),
    onUpdated: createFakeEvent(),
    onActivated: createFakeEvent(),
    onRemoved: createFakeEvent(),
  }

  const scripting = {
    executeScript: async (injection: {
      func?: (...args: unknown[]) => unknown
      args?: unknown[]
    }) => {
      if (!injection.func) {
        return []
      }
      return tabsCall({
        op: 'executeScript',
        func: injection.func.toString(),
        args: injection.args,
      })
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

  const declarativeNetRequest = new Proxy(
    {
      getSessionRules: async () => [],
      getDynamicRules: async () => [],
      getEnabledRulesets: async () => [],
      updateSessionRules: async () => undefined,
      updateDynamicRules: async () => undefined,
    },
    {
      get(target, key) {
        // Anything that awaits this object, or returns it from an async
        // function, would treat a `then` member as a promise.
        if (typeof key !== 'string' || key === 'then') {
          return undefined
        }
        if (key in target) {
          return target[key as keyof typeof target]
        }
        return createNoopNamespace(`declarativeNetRequest.${key}`)
      },
    }
  )

  const chromeObject: Record<string, unknown> = {
    runtime,
    tabs,
    scripting,
    alarms,
    declarativeNetRequest,
    storage: { ...storage, onChanged: onStorageChanged },
    permissions: { contains: async () => true },
    i18n: {
      getMessage: (key: string) => key,
      getUILanguage: () => navigator.language,
    },
    management: {
      getSelf: async () => ({ installType: 'development' }),
    },
    fontSettings: { getFontList: async () => [] },
  }

  if (role === 'content') {
    return {
      bus,
      lifecycle: { onInstalled, onStartup },
      chrome: {
        runtime: chromeObject.runtime,
        storage: chromeObject.storage,
        i18n: chromeObject.i18n,
      } as unknown as typeof chrome,
    }
  }

  return {
    bus,
    lifecycle: { onInstalled, onStartup },
    chrome: new Proxy(chromeObject, {
      get(target, key: string) {
        if (key in target) {
          return target[key]
        }
        // Code feature-detects namespaces such as chrome.dom, so only the
        // ones the background calls unconditionally get a no-op stand-in.
        if (NOOP_NAMESPACES.has(key)) {
          return createNoopNamespace(key)
        }
        return undefined
      },
    }) as unknown as typeof chrome,
  }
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
) {
  // The page owns storage through localStorage, which workers cannot reach,
  // so the background forwards its calls to the page.
  if (role !== 'background') {
    const areas = Object.fromEntries(
      STORAGE_AREAS.map((area) => {
        const storageArea = getStandaloneStorageArea(area)
        storageArea.onChanged.addListener((changes) => {
          onStorageChanged.dispatch(changes, area)
          if (role === 'content') {
            bus.emit('storageChanged', { area, changes })
          }
        })
        return [area, storageArea]
      })
    )
    if (role === 'content') {
      bus.handle('storage', async (payload) => {
        const call = payload as StorageCall
        const area = areas[call.area] as unknown as Record<
          string,
          (...args: unknown[]) => Promise<unknown>
        >
        return area[call.method](...call.args)
      })
    }
    return areas
  }

  return Object.fromEntries(
    STORAGE_AREAS.map((area) => {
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
      const call =
        (method: StorageCall['method']) =>
        (...args: unknown[]) =>
          bus.request('content', 'storage', { area, method, args })
      return [
        area,
        {
          get: call('get'),
          set: call('set'),
          remove: call('remove'),
          clear: call('clear'),
          getKeys: call('getKeys'),
          getBytesInUse: call('getBytesInUse'),
          setAccessLevel: async () => undefined,
          onChanged,
        },
      ]
    })
  )
}
