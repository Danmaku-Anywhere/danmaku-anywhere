import type { ContainerModuleLoadOptions } from 'inversify'
import { type ActionApi, ActionApiSymbol } from './ActionApi'
import { type AlarmsApi, AlarmsApiSymbol } from './AlarmsApi'
import { ChromeNetRequestApi } from './ChromeNetRequestApi'
import { type ContextMenusApi, ContextMenusApiSymbol } from './ContextMenusApi'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from './ExtensionRuntimeApi'
import { type FontSettingsApi, FontSettingsApiSymbol } from './FontSettingsApi'
import { type ManagementApi, ManagementApiSymbol } from './ManagementApi'
import { type NetRequestApi, NetRequestApiSymbol } from './NetRequestApi'
import { platform } from './platform'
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
  bind<ManagementApi>(ManagementApiSymbol).toDynamicValue(
    () => platform.management
  )
  // The standalone shim's declarativeNetRequest is a Proxy that answers any
  // property, `then` included, so binding it directly makes Inversify treat it
  // as a promise and refuse to resolve it synchronously.
  bind<NetRequestApi>(NetRequestApiSymbol).to(ChromeNetRequestApi)
}
