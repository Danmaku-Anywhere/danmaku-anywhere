import { Mutex } from 'async-mutex'
import type { SessionRulesApi } from '../browser.js'

const mutex = new Mutex()

let lastRuleId: number | undefined

// Every session DNR rule must take its id from here. Session rules outlive a
// service worker restart, so the counter starts above whatever ids are already
// installed.
export async function nextSessionRuleId(
  netRequest: SessionRulesApi
): Promise<number> {
  return mutex.runExclusive(async () => {
    if (lastRuleId === undefined) {
      const existing = await netRequest.getSessionRules()
      lastRuleId = existing.reduce((max, rule) => Math.max(max, rule.id), 0)
    }
    lastRuleId += 1
    return lastRuleId
  })
}
