import { installPlatform } from '@/common/platform/platform'
import type { ContextRole } from './bus'
import { createChromeShim } from './createChromeShim'

interface InstallOptions {
  role: ContextRole
  sessionId: string
  tabUrl: string
}

export function installStandalonePlatform(options: InstallOptions) {
  const manifest: chrome.runtime.ManifestV3 = {
    manifest_version: 3,
    name: 'Danmaku Anywhere',
    version: import.meta.env.VERSION,
    description: 'Danmaku Anywhere standalone preview',
  }
  const shim = createChromeShim({ ...options, manifest })
  installPlatform(shim.platform)
  return {
    bus: shim.bus,
    lifecycle: shim.lifecycle,
    sendToPage: shim.sendToPage,
  }
}
