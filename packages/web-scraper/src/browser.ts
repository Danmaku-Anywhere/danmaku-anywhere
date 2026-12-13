/// <reference types="chrome" preserve="true" />

export interface ScraperBrowser {
  tabs: Pick<typeof chrome.tabs, 'get' | 'update' | 'remove' | 'onRemoved'>
  windows: Pick<typeof chrome.windows, 'create' | 'remove'>
  webNavigation: Pick<
    typeof chrome.webNavigation,
    'onCompleted' | 'onErrorOccurred'
  >
  webRequest: Pick<
    typeof chrome.webRequest,
    'onSendHeaders' | 'onResponseStarted'
  >
  scripting: Pick<typeof chrome.scripting, 'executeScript'>
}

export interface SessionRulesApi {
  getSessionRules(): Promise<chrome.declarativeNetRequest.Rule[]>
  updateSessionRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions
  ): Promise<void>
}
