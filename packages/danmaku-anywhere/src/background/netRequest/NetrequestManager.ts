import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { COMMENT_UPLOAD_URL } from '@/common/options/providerConfig/constant'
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

const PROXY_RULE_ID = 3 // keep old id
const COMMENT_SHARE_RULE_ID = 4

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
    // Firefox gives every install its own extension host, so the referer would
    // identify the user. Shared comments are sent without it.
    {
      id: COMMENT_SHARE_RULE_ID,
      priority: 2,
      action: {
        type: RuleActionType.MODIFY_HEADERS,
        requestHeaders: [
          { header: 'Referer', operation: HeaderOperation.REMOVE },
        ],
      },
      condition: {
        urlFilter: `|${COMMENT_UPLOAD_URL}`,
        resourceTypes: [ResourceType.XMLHTTPREQUEST],
      },
    },
  ]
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
          removeRuleIds: [PROXY_RULE_ID, COMMENT_SHARE_RULE_ID],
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
