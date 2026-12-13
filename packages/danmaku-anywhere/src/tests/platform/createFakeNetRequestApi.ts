import type { NetRequestApi } from '@/common/platform/NetRequestApi'

type Rule = chrome.declarativeNetRequest.Rule

export interface FakeNetRequestApi extends NetRequestApi {
  sessionRules: Rule[]
  dynamicRules: Rule[]
  sessionUpdates: number
  getSessionRules(): Promise<Rule[]>
}

function applyUpdate(
  rules: Rule[],
  options: chrome.declarativeNetRequest.UpdateRuleOptions
): Rule[] {
  const removed = options.removeRuleIds ?? []
  const kept = rules.filter((rule) => !removed.includes(rule.id))
  for (const rule of options.addRules ?? []) {
    if (kept.some((existing) => existing.id === rule.id)) {
      throw new Error(`Rule with id ${rule.id} does not have a unique ID.`)
    }
    kept.push(rule)
  }
  return kept
}

// Every call yields a macrotask first, so concurrent callers interleave the
// way they can against the real API. getSessionRules is not part of
// NetRequestApi: the session rule id allocator in web-scraper still reads it
// from the chrome global, so tests put this fake there too.
export function createFakeNetRequestApi(): FakeNetRequestApi {
  const fake: FakeNetRequestApi = {
    sessionRules: [],
    dynamicRules: [],
    sessionUpdates: 0,
    getSessionRules: async () => {
      await yieldTask()
      return [...fake.sessionRules]
    },
    updateSessionRules: async (options) => {
      await yieldTask()
      fake.sessionUpdates += 1
      fake.sessionRules = applyUpdate(fake.sessionRules, options)
    },
    updateDynamicRules: async (options) => {
      await yieldTask()
      fake.dynamicRules = applyUpdate(fake.dynamicRules, options)
    },
    getEnabledRulesets: async () => [],
  }
  return fake
}

function yieldTask() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}
