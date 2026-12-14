import type { PlatformEvent } from './PlatformEvent'

export type TabUpdatedListener = (
  tabId: number,
  changeInfo: chrome.tabs.OnUpdatedInfo,
  tab: chrome.tabs.Tab
) => void

export type TabActivatedListener = (
  activeInfo: chrome.tabs.OnActivatedInfo
) => void

export interface TabsApi {
  get(tabId: number): Promise<chrome.tabs.Tab>
  query(queryInfo: chrome.tabs.QueryInfo): Promise<chrome.tabs.Tab[]>
  create(
    createProperties: chrome.tabs.CreateProperties
  ): Promise<chrome.tabs.Tab>
  reload(tabId: number): Promise<void>
  sendMessage(tabId: number, message: unknown): Promise<unknown>
  readonly onUpdated: PlatformEvent<TabUpdatedListener>
  readonly onActivated: PlatformEvent<TabActivatedListener>
}

export const TabsApiSymbol = Symbol.for('TabsApi')
