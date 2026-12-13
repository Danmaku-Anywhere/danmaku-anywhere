import type { PlatformEvent } from './PlatformEvent'

export type ContextMenuClickListener = (
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab
) => void

export interface ContextMenusApi {
  create(createProperties: chrome.contextMenus.CreateProperties): unknown
  remove(menuItemId: string | number): Promise<void>
  readonly onClicked: PlatformEvent<ContextMenuClickListener>
}

export const ContextMenusApiSymbol = Symbol.for('ContextMenusApi')
