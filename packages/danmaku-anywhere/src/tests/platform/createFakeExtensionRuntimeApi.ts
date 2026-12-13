import type {
  ExtensionRuntimeApi,
  InstalledListener,
  RuntimeMessageListener,
} from '@/common/platform/ExtensionRuntimeApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeExtensionRuntimeApi extends ExtensionRuntimeApi {
  reloads: number
  onInstalled: FakeEvent<InstalledListener>
  onStartup: FakeEvent<() => void>
  onConnect: FakeEvent<(port: chrome.runtime.Port) => void>
  onMessage: FakeEvent<RuntimeMessageListener>
  onMessageExternal: FakeEvent<RuntimeMessageListener>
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
