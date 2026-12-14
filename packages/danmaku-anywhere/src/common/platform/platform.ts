import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'
import type { ActionApi } from './ActionApi'
import type { AlarmsApi } from './AlarmsApi'
import type { ContextMenusApi } from './ContextMenusApi'
import type { DomApi } from './DomApi'
import type { ExtensionRuntimeApi } from './ExtensionRuntimeApi'
import type { FontSettingsApi } from './FontSettingsApi'
import type { I18nApi } from './I18nApi'
import type { ManagementApi } from './ManagementApi'
import type { NetRequestApi } from './NetRequestApi'
import type { PermissionsApi } from './PermissionsApi'
import type { ScriptingApi } from './ScriptingApi'
import type { StorageAreasApi } from './StorageAreasApi'
import type { TabsApi } from './TabsApi'
import type { WebRequestApi } from './WebRequestApi'
import type { WindowsApi } from './WindowsApi'

// The parts of the extension API the extension uses. The real chrome object,
// the standalone shim and the unit-test fake all satisfy it.
export interface Platform {
  readonly runtime: ExtensionRuntimeApi
  readonly storage: StorageAreasApi
  readonly i18n: I18nApi
  readonly tabs: TabsApi
  readonly windows: WindowsApi
  readonly scripting: ScriptingApi
  readonly alarms: AlarmsApi
  readonly declarativeNetRequest: NetRequestApi
  readonly action: ActionApi
  readonly contextMenus: ContextMenusApi
  readonly fontSettings: FontSettingsApi
  readonly management: ManagementApi
  readonly webNavigation: ScraperBrowser['webNavigation']
  // Not every browser exposes these, so callers check.
  readonly webRequest?: WebRequestApi
  readonly permissions?: PermissionsApi
  readonly dom?: DomApi
}

// What a content script gets, in Chrome and in the standalone preview.
export type ContentScriptPlatform = Pick<
  Platform,
  'runtime' | 'storage' | 'i18n' | 'dom'
>

let installed: Platform | ContentScriptPlatform | undefined

// The standalone preview and unit tests supply their own implementation here
// before any extension code runs.
export function installPlatform(api: Platform | ContentScriptPlatform): void {
  installed = api
}

function source(): Platform | undefined {
  if (installed) {
    // Like chrome's own types, Platform does not model the smaller API a
    // content script gets, so code that runs there checks before it reads.
    return installed as Platform
  }
  if (typeof chrome === 'undefined') {
    return undefined
  }
  return chrome
}

function api(): Platform {
  const resolved = source()
  if (!resolved) {
    throw new Error('No extension platform is available in this context')
  }
  return resolved
}

export function hasExtensionRuntime(): boolean {
  return !!source()?.runtime
}

// Getters resolve on each access, so whatever was installed last answers.
export const platform: Platform = {
  get runtime() {
    return api().runtime
  },
  get storage() {
    return api().storage
  },
  get i18n() {
    return api().i18n
  },
  get tabs() {
    return api().tabs
  },
  get windows() {
    return api().windows
  },
  get scripting() {
    return api().scripting
  },
  get alarms() {
    return api().alarms
  },
  get declarativeNetRequest() {
    return api().declarativeNetRequest
  },
  get action() {
    return api().action
  },
  get contextMenus() {
    return api().contextMenus
  },
  get fontSettings() {
    return api().fontSettings
  },
  get management() {
    return api().management
  },
  get webNavigation() {
    return api().webNavigation
  },
  get webRequest() {
    return source()?.webRequest
  },
  get permissions() {
    return source()?.permissions
  },
  get dom() {
    return source()?.dom
  },
}
