import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import {
  type NetRequestApi,
  NetRequestApiSymbol,
} from '@/common/platform/NetRequestApi'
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

const PROXY_RULE_ID = 3 // keep old id

// declarativeNetRequest rejects the whole update if any header SET op carries
// an undefined value, so only emit headers whose value is present and skip the
// rule entirely when the proxy is not configured.
function buildProxyRules(
  selfDomain: string
): chrome.declarativeNetRequest.Rule[] {
  const proxyUrl = import.meta.env.VITE_PROXY_URL
  if (!proxyUrl) {
    return []
  }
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
  return [
    {
      id: PROXY_RULE_ID,
      action: { type: RuleActionType.MODIFY_HEADERS, requestHeaders },
      condition: {
        urlFilter: `|${proxyUrl}`,
        resourceTypes: [ResourceType.XMLHTTPREQUEST],
      },
    },
  ]
}

@injectable('Singleton')
export class NetRequestManager {
  private logger: ILogger
  private readonly rules: chrome.declarativeNetRequest.Rule[]

  constructor(
    @inject(NetRequestApiSymbol) private netRequest: NetRequestApi,
    @inject(LoggerSymbol) logger: ILogger,
    @inject(ExtensionRuntimeApiSymbol)
    private readonly runtime: ExtensionRuntimeApi
  ) {
    this.logger = logger.sub('[NetRequestManager]')
    this.rules = buildProxyRules(getSelfDomain(runtime))
  }

  setup() {
    this.runtime.onInstalled.addListener(async () => {
      try {
        await this.netRequest.updateDynamicRules({
          removeRuleIds: [PROXY_RULE_ID],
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
    return this.netRequest.getEnabledRulesets()
  }
}
