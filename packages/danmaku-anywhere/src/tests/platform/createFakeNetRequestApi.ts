import type { NetRequestApi } from '@/common/platform/NetRequestApi'
import type { FakeBrowser } from './fakeBrowser'

type Rule = chrome.declarativeNetRequest.Rule

export interface FakeNetRequestApi extends NetRequestApi {
  sessionRules: Rule[]
  dynamicRules: Rule[]
  sessionUpdates: number
}

const FIREFOX_MISSING_RESOURCE_TYPES = ['webtransport', 'webbundle']

// Firefox validates against its own ResourceType enum and rejects the whole
// update when a rule lists a type it lacks.
function checkResourceTypes(
  browser: FakeBrowser,
  options: chrome.declarativeNetRequest.UpdateRuleOptions
) {
  if (browser !== 'firefox') {
    return
  }
  for (const [index, rule] of (options.addRules ?? []).entries()) {
    const types: string[] = rule.condition.resourceTypes ?? []
    const missing = types.find((type) => {
      return FIREFOX_MISSING_RESOURCE_TYPES.includes(type)
    })
    if (missing) {
      throw new Error(
        `Type error for parameter options (Error processing addRules.${index}.condition.resourceTypes: Invalid enumeration value "${missing}")`
      )
    }
  }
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
// way they can against the real API.
export function createFakeNetRequestApi(
  browser: FakeBrowser = 'chrome'
): FakeNetRequestApi {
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
      checkResourceTypes(browser, options)
      fake.sessionUpdates += 1
      fake.sessionRules = applyUpdate(fake.sessionRules, options)
    },
    updateDynamicRules: async (options) => {
      await yieldTask()
      checkResourceTypes(browser, options)
      fake.dynamicRules = applyUpdate(fake.dynamicRules, options)
    },
    getEnabledRulesets: async () => [],
  }
  return fake
}

function yieldTask() {
  return new Promise((resolve) => setTimeout(resolve, 0))
}
