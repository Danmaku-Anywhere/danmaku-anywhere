import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'
import type { DomApi } from '@/common/platform/DomApi'
import type { FontSettingsApi } from '@/common/platform/FontSettingsApi'
import type { I18nApi } from '@/common/platform/I18nApi'
import type { ManagementApi } from '@/common/platform/ManagementApi'
import type { PermissionsApi } from '@/common/platform/PermissionsApi'
import { installPlatform, type Platform } from '@/common/platform/platform'
import type { WebRequestApi } from '@/common/platform/WebRequestApi'
import { createFakeEvent } from '@/standalone/fakeEvent'
import { createFakeActionApi, type FakeActionApi } from './createFakeActionApi'
import { createFakeAlarmsApi, type FakeAlarmsApi } from './createFakeAlarmsApi'
import {
  createFakeContextMenusApi,
  type FakeContextMenusApi,
} from './createFakeContextMenusApi'
import {
  createFakeExtensionRuntimeApi,
  type FakeExtensionRuntimeApi,
} from './createFakeExtensionRuntimeApi'
import {
  createFakeNetRequestApi,
  type FakeNetRequestApi,
} from './createFakeNetRequestApi'
import { createFakePermissionsApi } from './createFakePermissionsApi'
import {
  createFakeScriptingApi,
  type FakeScriptingApi,
} from './createFakeScriptingApi'
import {
  createFakeStorageAreasApi,
  type FakeStorageAreasApi,
} from './createFakeStorageAreasApi'
import { createFakeTabsApi, type FakeTabsApi } from './createFakeTabsApi'
import {
  createFakeWindowsApi,
  type FakeWindowsApi,
} from './createFakeWindowsApi'

export interface FakePlatform extends Platform {
  runtime: FakeExtensionRuntimeApi
  storage: FakeStorageAreasApi
  i18n: I18nApi
  tabs: FakeTabsApi
  windows: FakeWindowsApi
  scripting: FakeScriptingApi
  alarms: FakeAlarmsApi
  declarativeNetRequest: FakeNetRequestApi
  action: FakeActionApi
  contextMenus: FakeContextMenusApi
  fontSettings: FontSettingsApi
  management: ManagementApi
  webNavigation: ScraperBrowser['webNavigation']
  webRequest: WebRequestApi
  permissions: PermissionsApi
  dom: DomApi
}

function createFakeWebRequestApi(): WebRequestApi {
  return {
    onSendHeaders: createFakeEvent(),
    onResponseStarted: createFakeEvent(),
    onHeadersReceived: createFakeEvent(),
  }
}

export function createFakePlatform(
  overrides: Partial<FakePlatform> = {}
): FakePlatform {
  return {
    runtime: createFakeExtensionRuntimeApi(),
    storage: createFakeStorageAreasApi(),
    i18n: { getMessage: (messageName) => messageName },
    tabs: createFakeTabsApi(),
    windows: createFakeWindowsApi(),
    scripting: createFakeScriptingApi(),
    alarms: createFakeAlarmsApi(),
    declarativeNetRequest: createFakeNetRequestApi(),
    action: createFakeActionApi(),
    contextMenus: createFakeContextMenusApi(),
    fontSettings: { getFontList: async () => [] },
    management: {
      getSelf: async () => ({
        id: 'test-extension-id',
        name: 'Test extension',
        shortName: 'Test extension',
        description: '',
        version: '1.0.0',
        enabled: true,
        mayDisable: true,
        installType: 'normal',
        type: 'extension',
        offlineEnabled: false,
        optionsUrl: '',
        isApp: false,
        permissions: [],
        hostPermissions: [],
      }),
    },
    webNavigation: {
      onCompleted: createFakeEvent(),
      onErrorOccurred: createFakeEvent(),
    },
    webRequest: createFakeWebRequestApi(),
    permissions: createFakePermissionsApi(),
    dom: { openOrClosedShadowRoot: (element) => element.shadowRoot },
    ...overrides,
  }
}

export function installFakePlatform(
  overrides: Partial<FakePlatform> = {}
): FakePlatform {
  const fake = createFakePlatform(overrides)
  installPlatform(fake)
  return fake
}
