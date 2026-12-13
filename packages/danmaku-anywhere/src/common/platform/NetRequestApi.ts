export interface NetRequestApi {
  updateDynamicRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions
  ): Promise<void>
  updateSessionRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions
  ): Promise<void>
  getEnabledRulesets(): Promise<string[]>
}

export const NetRequestApiSymbol = Symbol.for('NetRequestApi')
