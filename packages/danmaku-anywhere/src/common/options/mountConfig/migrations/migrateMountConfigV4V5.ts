/* oxlint-disable typescript/no-explicit-any -- no access to previous type when upgrading */
import { produce } from 'immer'
import { configsOf } from './configsOf'

// The policies come from another store, so a malformed one counts as a policy
// without AI instead of failing this store's upgrade.
function usesAi(integration: any): boolean {
  const options = integration.policy?.options
  return options?.useAI === true
}

export function migrateMountConfigV4V5(data: any, context: any): any {
  const policies = Array.isArray(context.xpathPolicy) ? context.xpathPolicy : []
  return configsOf(data).map((config: any) => {
    return produce<any>(config, (draft) => {
      if (!draft.integration) {
        draft.mode = 'manual'
        return
      }
      const integration = policies.find(
        (policy: any) => policy?.id === draft.integration
      )
      if (!integration) {
        return
      }
      if (usesAi(integration)) {
        draft.mode = 'ai'
        draft.integration = undefined
      } else {
        draft.mode = 'xpath'
      }
    })
  })
}
