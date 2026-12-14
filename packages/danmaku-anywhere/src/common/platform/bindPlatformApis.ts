import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'
import type { ContainerModuleLoadOptions } from 'inversify'
import { type ActionApi, ActionApiSymbol } from './ActionApi'
import { type AlarmsApi, AlarmsApiSymbol } from './AlarmsApi'
import { type ContextMenusApi, ContextMenusApiSymbol } from './ContextMenusApi'
import { type DomApi, DomApiSymbol } from './DomApi'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from './ExtensionRuntimeApi'
import { type FontSettingsApi, FontSettingsApiSymbol } from './FontSettingsApi'
import { type I18nApi, I18nApiSymbol } from './I18nApi'
import { type ManagementApi, ManagementApiSymbol } from './ManagementApi'
import { type NetRequestApi, NetRequestApiSymbol } from './NetRequestApi'
import { platform } from './platform'
import { scraperBrowser, ScraperBrowserSymbol } from './scraperBrowser'
import { type ScriptingApi, ScriptingApiSymbol } from './ScriptingApi'
import { type StorageAreasApi, StorageAreasApiSymbol } from './StorageAreasApi'
import { type TabsApi, TabsApiSymbol } from './TabsApi'
import { type WindowsApi, WindowsApiSymbol } from './WindowsApi'

export function bindPlatformApis({ bind }: ContainerModuleLoadOptions): void {
  bind<ExtensionRuntimeApi>(ExtensionRuntimeApiSymbol).toDynamicValue(
    () => platform.runtime
  )
  bind<StorageAreasApi>(StorageAreasApiSymbol).toDynamicValue(
    () => platform.storage
  )
  bind<TabsApi>(TabsApiSymbol).toDynamicValue(() => platform.tabs)
  bind<WindowsApi>(WindowsApiSymbol).toDynamicValue(() => platform.windows)
  bind<ScriptingApi>(ScriptingApiSymbol).toDynamicValue(
    () => platform.scripting
  )
  bind<AlarmsApi>(AlarmsApiSymbol).toDynamicValue(() => platform.alarms)
  bind<ActionApi>(ActionApiSymbol).toDynamicValue(() => platform.action)
  bind<ContextMenusApi>(ContextMenusApiSymbol).toDynamicValue(
    () => platform.contextMenus
  )
  bind<FontSettingsApi>(FontSettingsApiSymbol).toDynamicValue(
    () => platform.fontSettings
  )
  bind<DomApi>(DomApiSymbol).toDynamicValue(() => platform.dom ?? {})
  bind<I18nApi>(I18nApiSymbol).toDynamicValue(() => platform.i18n)
  bind<ManagementApi>(ManagementApiSymbol).toDynamicValue(
    () => platform.management
  )
  bind<ScraperBrowser>(ScraperBrowserSymbol).toConstantValue(scraperBrowser)
  bind<NetRequestApi>(NetRequestApiSymbol).toDynamicValue(
    () => platform.declarativeNetRequest
  )
}
