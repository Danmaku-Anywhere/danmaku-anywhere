import { injectable } from 'inversify'
import type { NetRequestApi } from './NetRequestApi'

@injectable('Singleton')
export class ChromeNetRequestApi implements NetRequestApi {
  updateDynamicRules(options: chrome.declarativeNetRequest.UpdateRuleOptions) {
    return chrome.declarativeNetRequest.updateDynamicRules(options)
  }

  updateSessionRules(options: chrome.declarativeNetRequest.UpdateRuleOptions) {
    return chrome.declarativeNetRequest.updateSessionRules(options)
  }

  getEnabledRulesets() {
    return chrome.declarativeNetRequest.getEnabledRulesets()
  }
}
