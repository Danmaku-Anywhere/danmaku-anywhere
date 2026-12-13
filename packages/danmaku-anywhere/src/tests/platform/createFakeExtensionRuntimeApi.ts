import type {
  ExtensionRuntimeApi,
  InstalledListener,
} from '@/common/platform/ExtensionRuntimeApi'
import type { RuntimeMessageListener } from '@/common/platform/platform'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeExtensionRuntimeApi extends ExtensionRuntimeApi {
  manifest: chrome.runtime.Manifest
  reloads: number
  onInstalled: FakeEvent<InstalledListener>
  onStartup: FakeEvent<() => void>
  onMessage: FakeEvent<RuntimeMessageListener>
  onMessageExternal: FakeEvent<RuntimeMessageListener>
}

export function createFakeExtensionRuntimeApi(
  manifest: Partial<chrome.runtime.ManifestV3> = {}
): FakeExtensionRuntimeApi {
  const fake: FakeExtensionRuntimeApi = {
    manifest: {
      manifest_version: 3,
      name: 'Test extension',
      version: '1.0.0',
      ...manifest,
    },
    reloads: 0,
    getURL: (path) => `chrome-extension://test/${path.replace(/^\//, '')}`,
    getManifest: () => fake.manifest,
    getPlatformInfo: async () => ({ os: 'linux', arch: 'x86-64' }),
    reload: () => {
      fake.reloads += 1
    },
    onInstalled: createFakeEvent(),
    onStartup: createFakeEvent(),
    onMessage: createFakeEvent(),
    onMessageExternal: createFakeEvent(),
  }
  return fake
}
