import type {
  TabActivatedListener,
  TabsApi,
  TabUpdatedListener,
} from '@/common/platform/TabsApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'
import { createFakeTab } from './createFakeTab'

export interface FakeTabsApi extends TabsApi {
  tabs: chrome.tabs.Tab[]
  reloaded: number[]
  created: chrome.tabs.CreateProperties[]
  onUpdated: FakeEvent<TabUpdatedListener>
  onActivated: FakeEvent<TabActivatedListener>
}

// query ignores the filter and answers with every tab; tests that depend on
// the filter replace it.
export function createFakeTabsApi(tabs: chrome.tabs.Tab[] = []): FakeTabsApi {
  const fake: FakeTabsApi = {
    tabs,
    reloaded: [],
    created: [],
    get: async (tabId) => {
      const tab = fake.tabs.find((candidate) => candidate.id === tabId)
      if (!tab) {
        throw new Error(`No tab with id: ${tabId}.`)
      }
      return tab
    },
    query: async () => [...fake.tabs],
    create: async (createProperties) => {
      fake.created.push(createProperties)
      const ids = fake.tabs.map((tab) => tab.id ?? 0)
      const tab = createFakeTab({
        id: Math.max(0, ...ids) + 1,
        url: createProperties.url,
      })
      fake.tabs.push(tab)
      return tab
    },
    reload: async (tabId) => {
      fake.reloaded.push(tabId)
    },
    onUpdated: createFakeEvent<TabUpdatedListener>(),
    onActivated: createFakeEvent<TabActivatedListener>(),
  }
  return fake
}
