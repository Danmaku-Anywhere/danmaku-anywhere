import { nextSessionRuleId } from '@danmaku-anywhere/web-scraper'
import { platform } from '@/common/platform/platform'

export interface SessionRuleHandle {
  ruleId: number
  removeRule: () => Promise<void>
  [Symbol.asyncDispose](): Promise<void>
}

export async function removeSessionRule(ruleId: number): Promise<void> {
  await platform.declarativeNetRequest.updateSessionRules({
    removeRuleIds: [ruleId],
  })
}

export async function addSessionRule(
  buildRule: (id: number) => chrome.declarativeNetRequest.Rule
): Promise<SessionRuleHandle> {
  const ruleId = await nextSessionRuleId(platform.declarativeNetRequest)
  await platform.declarativeNetRequest.updateSessionRules({
    addRules: [buildRule(ruleId)],
  })

  return {
    ruleId,
    removeRule: () => removeSessionRule(ruleId),
    async [Symbol.asyncDispose]() {
      await removeSessionRule(ruleId)
    },
  }
}
