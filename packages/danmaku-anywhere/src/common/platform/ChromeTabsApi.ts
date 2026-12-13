import { injectable } from 'inversify'
import type { TabsApi } from './TabsApi'

@injectable('Singleton')
export class ChromeTabsApi implements TabsApi {
  query(queryInfo: chrome.tabs.QueryInfo) {
    return chrome.tabs.query(queryInfo)
  }

  create(createProperties: chrome.tabs.CreateProperties) {
    return chrome.tabs.create(createProperties)
  }

  reload(tabId: number) {
    return chrome.tabs.reload(tabId)
  }

  get onUpdated() {
    return chrome.tabs.onUpdated
  }

  get onActivated() {
    return chrome.tabs.onActivated
  }
}
