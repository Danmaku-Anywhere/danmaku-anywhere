// Each getter reads `chrome` on access, so a global installed after import
// (the standalone shim, the unit test fake) is the one that answers.
function chromeGlobal(): typeof chrome | undefined {
  if (typeof chrome === 'undefined') {
    return undefined
  }
  return chrome
}

export function hasExtensionRuntime(): boolean {
  return !!chromeGlobal()?.runtime
}

export type RuntimeMessageEvent = typeof chrome.runtime.onMessage

export const platform = {
  get runtime(): typeof chrome.runtime {
    return chrome.runtime
  },
  get storage(): typeof chrome.storage {
    return chrome.storage
  },
  get i18n(): typeof chrome.i18n {
    return chrome.i18n
  },
  get tabs(): typeof chrome.tabs {
    return chrome.tabs
  },
  get windows(): typeof chrome.windows {
    return chrome.windows
  },
  get scripting(): typeof chrome.scripting {
    return chrome.scripting
  },
  get alarms(): typeof chrome.alarms {
    return chrome.alarms
  },
  get declarativeNetRequest(): typeof chrome.declarativeNetRequest {
    return chrome.declarativeNetRequest
  },
  get action(): typeof chrome.action {
    return chrome.action
  },
  get contextMenus(): typeof chrome.contextMenus {
    return chrome.contextMenus
  },
  get fontSettings(): typeof chrome.fontSettings {
    return chrome.fontSettings
  },
  get management(): typeof chrome.management {
    return chrome.management
  },
  get webNavigation(): typeof chrome.webNavigation {
    return chrome.webNavigation
  },
  // Absent in some browsers and in the standalone preview, so callers check.
  get webRequest(): typeof chrome.webRequest | undefined {
    return chromeGlobal()?.webRequest
  },
  get permissions(): typeof chrome.permissions | undefined {
    return chromeGlobal()?.permissions
  },
  get dom(): typeof chrome.dom | undefined {
    return chromeGlobal()?.dom
  },
}
