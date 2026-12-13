import type { RuntimeMessageListener } from '@/common/platform/platform'
import type {
  InstalledListener,
  RuntimeApi,
} from '@/common/platform/RuntimeApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeRuntimeApi extends RuntimeApi {
  manifest: chrome.runtime.Manifest
  reloads: number
  onInstalled: FakeEvent<InstalledListener>
  onStartup: FakeEvent<() => void>
  onMessage: FakeEvent<RuntimeMessageListener>
  onMessageExternal: FakeEvent<RuntimeMessageListener>
}

export function createFakeRuntimeApi(
  manifest: Partial<chrome.runtime.ManifestV3> = {}
): FakeRuntimeApi {
  const fake: FakeRuntimeApi = {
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
