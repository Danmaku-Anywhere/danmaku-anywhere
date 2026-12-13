import { nextSessionRuleId } from '@danmaku-anywhere/web-scraper'
import type { NetRequestApi } from '@/common/platform/NetRequestApi'

export interface SessionRuleHandle {
  ruleId: number
  removeRule: () => Promise<void>
  [Symbol.asyncDispose](): Promise<void>
}

export async function removeSessionRule(
  netRequest: NetRequestApi,
  ruleId: number
): Promise<void> {
  await netRequest.updateSessionRules({
    removeRuleIds: [ruleId],
  })
}

export async function addSessionRule(
  netRequest: NetRequestApi,
  buildRule: (id: number) => chrome.declarativeNetRequest.Rule
): Promise<SessionRuleHandle> {
  const ruleId = await nextSessionRuleId(netRequest)
  await netRequest.updateSessionRules({
    addRules: [buildRule(ruleId)],
  })

  return {
    ruleId,
    removeRule: () => removeSessionRule(netRequest, ruleId),
    async [Symbol.asyncDispose]() {
      await removeSessionRule(netRequest, ruleId)
    },
  }
}
