import type { SessionRulesApi } from '@danmaku-anywhere/web-scraper'

export interface NetRequestApi extends SessionRulesApi {
  updateDynamicRules(
    options: chrome.declarativeNetRequest.UpdateRuleOptions
  ): Promise<void>
  getEnabledRulesets(): Promise<string[]>
}

export const NetRequestApiSymbol = Symbol.for('NetRequestApi')
