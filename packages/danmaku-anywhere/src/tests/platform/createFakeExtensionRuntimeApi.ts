import type {
  ExtensionRuntimeApi,
  InstalledListener,
  PlatformPort,
  RuntimeMessageListener,
} from '@/common/platform/ExtensionRuntimeApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeExtensionRuntimeApi extends ExtensionRuntimeApi {
  reloads: number
  onInstalled: FakeEvent<InstalledListener>
  onStartup: FakeEvent<() => void>
  onConnect: FakeEvent<(port: FakePort) => void>
  onMessage: FakeEvent<RuntimeMessageListener>
  onMessageExternal: FakeEvent<RuntimeMessageListener>
}

export interface FakePort extends PlatformPort {
  readonly onMessage: FakeEvent<
    Parameters<PlatformPort['onMessage']['addListener']>[0]
  >
  readonly onDisconnect: FakeEvent<(port: PlatformPort) => void>
  connected: boolean
}

// Extension messaging carries JSON, so the receiver gets a copy and loses
// anything JSON cannot hold.
function asMessage(value: unknown): unknown {
  const json = JSON.stringify(value)
  if (json === undefined) {
    return undefined
  }
  return JSON.parse(json)
}

// Chrome delivers port messages and disconnects in a later task.
function later(deliver: () => void) {
  setTimeout(deliver, 0)
}

export function createPortPair(
  name: string,
  sender?: chrome.runtime.MessageSender
) {
  const ends: FakePort[] = []
  function createEnd(index: 0 | 1): FakePort {
    const peer = () => ends[1 - index]
    const port: FakePort = {
      name,
      // Only the end handed to onConnect knows who connected.
      sender: index === 1 ? sender : undefined,
      connected: true,
      postMessage: (message) => {
        if (!port.connected) {
          throw new Error('Attempting to use a disconnected port object')
        }
        const copy = asMessage(message)
        later(() => {
          void peer().onMessage.dispatch(copy, peer())
        })
      },
      disconnect: () => {
        if (!port.connected) {
          return
        }
        port.connected = false
        peer().connected = false
        later(() => {
          void peer().onDisconnect.dispatch(peer())
        })
      },
      onMessage: createFakeEvent(),
      onDisconnect: createFakeEvent(),
    }
    return port
  }
  ends.push(createEnd(0), createEnd(1))
  return { local: ends[0], remote: ends[1] }
}

// Chrome resolves with the first response a listener sends, waits for a
// listener that returns true, and rejects when nothing is listening.
function deliverMessage(
  onMessage: FakeEvent<RuntimeMessageListener>,
  message: unknown
): Promise<unknown> {
  const listeners = onMessage.listeners()
  if (listeners.length === 0) {
    return Promise.reject(
      new Error('Could not establish connection. Receiving end does not exist.')
    )
  }
  return new Promise((resolve) => {
    let waiting = false
    for (const listener of listeners) {
      const result: unknown = listener(
        asMessage(message),
        { id: 'test-extension-id' },
        (response) => resolve(asMessage(response))
      )
      if (result === true) {
        waiting = true
      }
    }
    if (!waiting) {
      resolve(undefined)
    }
  })
}

export function createFakeExtensionRuntimeApi(
  manifest: Partial<chrome.runtime.ManifestV3> = {}
): FakeExtensionRuntimeApi {
  const fullManifest: chrome.runtime.Manifest = {
    manifest_version: 3,
    name: 'Test extension',
    version: '1.0.0',
    ...manifest,
  }
  const fake: FakeExtensionRuntimeApi = {
    reloads: 0,
    id: 'test-extension-id',
    getURL: (path) =>
      `chrome-extension://test-extension-id/${path.replace(/^\//, '')}`,
    getManifest: () => fullManifest,
    getPlatformInfo: async () => ({ os: 'linux', arch: 'x86-64' }),
    sendMessage: (message) => deliverMessage(fake.onMessage, message),
    connect: ({ name = '' } = {}) => {
      const { local, remote } = createPortPair(name, { id: fake.id })
      if (fake.onConnect.hasListeners()) {
        void fake.onConnect.dispatch(remote)
      } else {
        remote.disconnect()
      }
      return local
    },
    reload: () => {
      fake.reloads += 1
    },
    onInstalled: createFakeEvent(),
    onStartup: createFakeEvent(),
    onConnect: createFakeEvent(),
    onMessage: createFakeEvent(),
    onMessageExternal: createFakeEvent(),
  }
  return fake
}
