import type {
  TabActivatedListener,
  TabRemovedListener,
  TabsApi,
  TabUpdatedListener,
} from '@/common/platform/TabsApi'
import { matchUrl } from '@/common/utils/matchUrl'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'
import { createFakeTab } from './createFakeTab'

export interface FakeTabsApi extends TabsApi {
  tabs: chrome.tabs.Tab[]
  currentWindowId: number
  reloaded: number[]
  created: chrome.tabs.CreateProperties[]
  sent: { tabId: number; message: unknown }[]
  onUpdated: FakeEvent<TabUpdatedListener>
  onActivated: FakeEvent<TabActivatedListener>
  onRemoved: FakeEvent<TabRemovedListener>
}

function matchesQuery(
  tab: chrome.tabs.Tab,
  query: chrome.tabs.QueryInfo,
  currentWindowId: number
): boolean {
  if (query.active !== undefined && tab.active !== query.active) {
    return false
  }
  if (query.windowId !== undefined && tab.windowId !== query.windowId) {
    return false
  }
  if (query.discarded !== undefined && tab.discarded !== query.discarded) {
    return false
  }
  const inCurrentWindow = tab.windowId === currentWindowId
  if (
    query.currentWindow !== undefined &&
    inCurrentWindow !== query.currentWindow
  ) {
    return false
  }
  if (
    query.lastFocusedWindow !== undefined &&
    inCurrentWindow !== query.lastFocusedWindow
  ) {
    return false
  }
  if (query.url === undefined) {
    return true
  }
  const patterns = typeof query.url === 'string' ? [query.url] : query.url
  const url = tab.url
  if (!url) {
    return false
  }
  return patterns.some((pattern) => matchUrl(url, pattern))
}

// The current window is also the last focused one.
export function createFakeTabsApi(
  tabs: chrome.tabs.Tab[] = [],
  currentWindowId = 1
): FakeTabsApi {
  const fake: FakeTabsApi = {
    tabs,
    currentWindowId,
    reloaded: [],
    created: [],
    sent: [],
    get: async (tabId) => {
      const tab = fake.tabs.find((candidate) => candidate.id === tabId)
      if (!tab) {
        throw new Error(`No tab with id: ${tabId}.`)
      }
      return tab
    },
    query: async (queryInfo) => {
      return fake.tabs.filter((tab) => {
        return matchesQuery(tab, queryInfo, fake.currentWindowId)
      })
    },
    create: async (createProperties) => {
      fake.created.push(createProperties)
      const ids = fake.tabs.map((tab) => tab.id ?? 0)
      const tab = createFakeTab({
        id: Math.max(0, ...ids) + 1,
        url: createProperties.url,
        windowId: createProperties.windowId ?? fake.currentWindowId,
        active: createProperties.active ?? true,
      })
      if (tab.active) {
        for (const other of fake.tabs) {
          if (other.windowId === tab.windowId) {
            other.active = false
          }
        }
      }
      fake.tabs.push(tab)
      return tab
    },
    reload: async (tabId) => {
      fake.reloaded.push(tabId)
    },
    update: async (tabId, updateProperties) => {
      const tab = await fake.get(tabId)
      Object.assign(tab, updateProperties)
      return tab
    },
    remove: async (tabId) => {
      const tab = await fake.get(tabId)
      fake.tabs = fake.tabs.filter((candidate) => candidate !== tab)
      await fake.onRemoved.dispatch(tabId, {
        windowId: tab.windowId,
        isWindowClosing: false,
      })
    },
    sendMessage: async (tabId, message) => {
      await fake.get(tabId)
      fake.sent.push({ tabId, message })
      return undefined
    },
    onUpdated: createFakeEvent<TabUpdatedListener>(),
    onActivated: createFakeEvent<TabActivatedListener>(),
    onRemoved: createFakeEvent<TabRemovedListener>(),
  }
  return fake
}
