import { injectable } from 'inversify'
import type { NetRequestApi } from './NetRequestApi'
import { platform } from './platform'

@injectable('Singleton')
export class ChromeNetRequestApi implements NetRequestApi {
  updateDynamicRules(options: chrome.declarativeNetRequest.UpdateRuleOptions) {
    return platform.declarativeNetRequest.updateDynamicRules(options)
  }

  updateSessionRules(options: chrome.declarativeNetRequest.UpdateRuleOptions) {
    return platform.declarativeNetRequest.updateSessionRules(options)
  }

  getEnabledRulesets() {
    return platform.declarativeNetRequest.getEnabledRulesets()
  }

  getSessionRules() {
    return platform.declarativeNetRequest.getSessionRules()
  }
}
