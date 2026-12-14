import type { SetHeaderRule } from '@danmaku-anywhere/extension-protocol'
import { Mutex } from 'async-mutex'
import type { SessionRulesApi } from '../browser.js'
import { nextSessionRuleId } from './sessionRuleIds.js'

const headerRuleMutex = new Mutex()

export type HeaderRuleBrowser = 'chrome' | 'firefox'

// Other session rules (setSessionHeader, the media CORS bypass) can share the
// exact urlFilter, but only header rules cover main_frame.
function isHeaderRuleFor(
  rule: chrome.declarativeNetRequest.Rule,
  url: string
): boolean {
  return (
    rule.condition.urlFilter === `|${url}` &&
    rule.condition.resourceTypes?.includes('main_frame') === true
  )
}

function targetsSameTab(
  rule: chrome.declarativeNetRequest.Rule,
  tabId: number | undefined
): boolean {
  const tabIds = rule.condition.tabIds
  if (tabId === undefined) {
    return tabIds === undefined
  }
  return tabIds?.length === 1 && tabIds[0] === tabId
}

// tabId scopes the rule to the tab that asked for it. The rule forces
// Access-Control-Allow-Origin: *, so leaving it unscoped would hand every tab
// in the browser a CORS bypass for the matched url.
export const setRequestHeaderRule = async (
  netRequest: SessionRulesApi,
  headerRule: SetHeaderRule,
  tabId?: number,
  browserName: HeaderRuleBrowser = 'chrome'
): Promise<number> => {
  return headerRuleMutex.runExclusive(() => {
    return installHeaderRule(netRequest, headerRule, tabId, browserName)
  })
}

// Removes a rule returned by setRequestHeaderRule. A rule another tab asked for
// is left alone, as is an id that has already been replaced or removed.
export const removeRequestHeaderRule = async (
  netRequest: SessionRulesApi,
  ruleId: number,
  tabId?: number
): Promise<void> => {
  return headerRuleMutex.runExclusive(async () => {
    const existingRules = await netRequest.getSessionRules()
    const rule = existingRules.find((r) => r.id === ruleId)
    if (!rule || !targetsSameTab(rule, tabId)) {
      return
    }
    await netRequest.updateSessionRules({
      removeRuleIds: [ruleId],
    })
  })
}

async function installHeaderRule(
  netRequest: SessionRulesApi,
  headerRule: SetHeaderRule,
  tabId: number | undefined,
  browserName: HeaderRuleBrowser
): Promise<number> {
  const existingRules = await netRequest.getSessionRules()

  const prevRule = existingRules.find((rule) => {
    return isHeaderRuleFor(rule, headerRule.url) && targetsSameTab(rule, tabId)
  })

  const ruleId = await nextSessionRuleId(netRequest)

  const resourceTypes: (
    | 'object'
    | 'main_frame'
    | 'sub_frame'
    | 'stylesheet'
    | 'xmlhttprequest'
    | 'csp_report'
    | 'font'
    | 'image'
    | 'ping'
    | 'script'
    | 'media'
    | 'websocket'
    | 'webbundle'
    | 'other'
    | 'webtransport'
  )[] = [
    'main_frame',
    'sub_frame',
    'stylesheet',
    'xmlhttprequest',
    'csp_report',
    'font',
    'image',
    'ping',
    'script',
    'object',
    'media',
    'websocket',
    'other',
  ]

  // Firefox rejects the whole rule when it lists a resource type it lacks.
  if (browserName === 'chrome') {
    resourceTypes.push('webtransport', 'webbundle')
  }

  const headersToSet =
    headerRule.headers?.map(
      (h): chrome.declarativeNetRequest.ModifyHeaderInfo => {
        return {
          header: h.name,
          operation: 'set',
          value: h.value!,
        }
      }
    ) ?? []

  const requestHeaders: chrome.declarativeNetRequest.ModifyHeaderInfo[] = [
    ...headersToSet,
    {
      header: 'Referer',
      operation: 'set',
      value: headerRule.referer,
    },
  ]

  const action: chrome.declarativeNetRequest.RuleAction = {
    type: 'modifyHeaders',
    requestHeaders,
  }

  if (headerRule.origin) {
    requestHeaders.push({
      header: 'Origin',
      operation: 'set',
      value: headerRule.origin,
    })
    action.responseHeaders = [
      {
        header: 'Access-Control-Allow-Origin',
        operation: 'set',
        value: '*',
      },
    ]
  }

  await netRequest.updateSessionRules({
    addRules: [
      {
        id: ruleId,
        action,
        condition: {
          urlFilter: `|${headerRule.url}`,
          resourceTypes: resourceTypes,
          tabIds: tabId === undefined ? undefined : [tabId],
        },
      },
    ],
    removeRuleIds: prevRule ? [prevRule.id] : [],
  })
  return ruleId
}
