import { inject, injectable } from 'inversify'
import { getApiAddresses } from '@/common/apiAddress/apiAddresses'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { platform } from '@/common/platform/platform'
import { getSelfDomain } from './getSelfDomain'

// these enums are not defined in Firefox, so we need to define them ourselves
enum RuleActionType {
  BLOCK = 'block',
  REDIRECT = 'redirect',
  ALLOW = 'allow',
  UPGRADE_SCHEME = 'upgradeScheme',
  MODIFY_HEADERS = 'modifyHeaders',
  ALLOW_ALL_REQUESTS = 'allowAllRequests',
}

enum HeaderOperation {
  APPEND = 'append',
  SET = 'set',
  REMOVE = 'remove',
}

enum ResourceType {
  MAIN_FRAME = 'main_frame',
  SUB_FRAME = 'sub_frame',
  STYLESHEET = 'stylesheet',
  SCRIPT = 'script',
  IMAGE = 'image',
  FONT = 'font',
  OBJECT = 'object',
  XMLHTTPREQUEST = 'xmlhttprequest',
  PING = 'ping',
  CSP_REPORT = 'csp_report',
  MEDIA = 'media',
  WEBSOCKET = 'websocket',
  OTHER = 'other',
}

// One for each API address. 3 is the id that installed versions already use.
const PROXY_RULE_IDS = [3, 5, 6]

// declarativeNetRequest rejects the whole update if any header SET op carries
// an undefined value, so only emit headers whose value is present and skip the
// rule entirely when the proxy is not configured. The server only trusts requests
// with this Origin, so every address it answers on needs the rule. The slash
// keeps the address that is a path on our website from matching its other pages.
function buildProxyRules(
  selfDomain: string
): chrome.declarativeNetRequest.Rule[] {
  const proxyOrigin = import.meta.env.VITE_PROXY_ORIGIN
  const requestHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = []
  if (proxyOrigin) {
    requestHeaders.push({
      header: 'Origin',
      operation: HeaderOperation.SET,
      value: proxyOrigin,
    })
  }
  if (selfDomain) {
    requestHeaders.push({
      header: 'Referer',
      operation: HeaderOperation.SET,
      value: selfDomain,
    })
  }
  requestHeaders.push({ header: 'Cookie', operation: HeaderOperation.REMOVE })
  return getApiAddresses().map((address, index) => ({
    id: PROXY_RULE_IDS[index],
    action: { type: RuleActionType.MODIFY_HEADERS, requestHeaders },
    condition: {
      urlFilter: `|${address}/`,
      resourceTypes: [ResourceType.XMLHTTPREQUEST],
    },
  }))
}

@injectable('Singleton')
export class NetRequestManager {
  private logger: ILogger
  private readonly rules: chrome.declarativeNetRequest.Rule[]

  constructor(@inject(LoggerSymbol) logger: ILogger) {
    this.logger = logger.sub('[NetRequestManager]')
    this.rules = buildProxyRules(getSelfDomain())
  }

  setup() {
    platform.runtime.onInstalled.addListener(async () => {
      try {
        await platform.declarativeNetRequest.updateDynamicRules({
          removeRuleIds: PROXY_RULE_IDS,
          addRules: this.rules,
        })
        this.logger.debug('Updated net request dynamic rules')
      } catch (e) {
        this.logger.error('Failed to update net request dynamic rules', e)
      }
    })
  }

  async getRules() {
    return this.rules
  }

  async getEnabledStaticRulesets() {
    return platform.declarativeNetRequest.getEnabledRulesets()
  }
}
