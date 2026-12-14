/// <reference types="chrome" preserve="true" />

interface ScraperEvent<T extends (...args: never[]) => void> {
  addListener(listener: T): void
  removeListener(listener: T): void
}

interface WebRequestEvent<T extends (...args: never[]) => void> {
  addListener(
    listener: T,
    filter: chrome.webRequest.RequestFilter,
    extraInfoSpec?: string[]
  ): void
  removeListener(listener: T): void
}

export interface ScraperBrowser {
  tabs: {
    get(tabId: number): Promise<chrome.tabs.Tab>
    update(
      tabId: number,
      updateProperties: chrome.tabs.UpdateProperties
    ): Promise<chrome.tabs.Tab | undefined>
    remove(tabId: number): Promise<void>
    onRemoved: ScraperEvent<
      (tabId: number, removeInfo: chrome.tabs.OnRemovedInfo) => void
    >
  }
  windows: {
    create(
      createData: chrome.windows.CreateData
    ): Promise<chrome.windows.Window | undefined>
    remove(windowId: number): Promise<void>
  }
  webNavigation: {
    onCompleted: ScraperEvent<
      (details: chrome.webNavigation.WebNavigationFramedCallbackDetails) => void
    >
    onErrorOccurred: ScraperEvent<
      (
        details: chrome.webNavigation.WebNavigationFramedErrorCallbackDetails
      ) => void
    >
  }
  webRequest: {
    onSendHeaders: WebRequestEvent<
      (details: chrome.webRequest.OnSendHeadersDetails) => void
    >
    onResponseStarted: WebRequestEvent<
      (details: chrome.webRequest.OnResponseStartedDetails) => void
    >
  }
  scripting: {
    executeScript<Args extends unknown[], Result>(
      injection: chrome.scripting.ScriptInjection<Args, Result>
    ): Promise<chrome.scripting.InjectionResult<Awaited<Result>>[]>
  }
}

export interface SessionRulesApi {
  getSessionRules(): Promise<chrome.declarativeNetRequest.Rule[]>
  updateSessionRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions
  ): Promise<void>
}
