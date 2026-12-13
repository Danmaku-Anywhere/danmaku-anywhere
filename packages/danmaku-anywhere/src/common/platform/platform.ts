import type { PlatformEvent } from './PlatformEvent'

let installed: typeof chrome | undefined

// The standalone preview runs outside an extension and supplies its own
// implementation here before any extension module is imported.
export function installPlatform(api: typeof chrome): void {
  installed = api
}

function source(): typeof chrome | undefined {
  if (installed) {
    return installed
  }
  if (typeof chrome === 'undefined') {
    return undefined
  }
  return chrome
}

// Getters resolve on each access, so the unit-test fake that replaces the
// global between tests is the one that answers.
function api(): typeof chrome {
  const resolved = source()
  if (!resolved) {
    throw new Error('No extension platform is available in this context')
  }
  return resolved
}

export function hasExtensionRuntime(): boolean {
  return !!source()?.runtime
}

export type RuntimeMessageListener = Parameters<
  typeof chrome.runtime.onMessage.addListener
>[0]

export type RuntimeMessageEvent = PlatformEvent<RuntimeMessageListener>

export const platform = {
  get runtime(): typeof chrome.runtime {
    return api().runtime
  },
  get storage(): typeof chrome.storage {
    return api().storage
  },
  get i18n(): typeof chrome.i18n {
    return api().i18n
  },
  get tabs(): typeof chrome.tabs {
    return api().tabs
  },
  get windows(): typeof chrome.windows {
    return api().windows
  },
  get scripting(): typeof chrome.scripting {
    return api().scripting
  },
  get alarms(): typeof chrome.alarms {
    return api().alarms
  },
  get declarativeNetRequest(): typeof chrome.declarativeNetRequest {
    return api().declarativeNetRequest
  },
  get action(): typeof chrome.action {
    return api().action
  },
  get contextMenus(): typeof chrome.contextMenus {
    return api().contextMenus
  },
  get fontSettings(): typeof chrome.fontSettings {
    return api().fontSettings
  },
  get management(): typeof chrome.management {
    return api().management
  },
  get webNavigation(): typeof chrome.webNavigation {
    return api().webNavigation
  },
  // Absent in some browsers and in the standalone preview, so callers check.
  get webRequest(): typeof chrome.webRequest | undefined {
    return source()?.webRequest
  },
  get permissions(): typeof chrome.permissions | undefined {
    return source()?.permissions
  },
  get dom(): typeof chrome.dom | undefined {
    return source()?.dom
  },
}
