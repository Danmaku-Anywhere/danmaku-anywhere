/* oxlint-disable typescript/no-explicit-any -- no access to previous type when upgrading */
import { produce } from 'immer'
import { configsOf } from './configsOf'

export function migrateMountConfigV4V5(data: any, context: any): any {
  return configsOf(data).map((config: any) => {
    return produce<any>(config, (draft) => {
      if (!draft.integration) {
        draft.mode = 'manual'
        return
      }
      const integration = (context.xpathPolicy ?? []).find(
        (policy: any) => policy.id === draft.integration
      )
      if (!integration) {
        return
      }
      if (integration.policy.options.useAI) {
        draft.mode = 'ai'
        draft.integration = undefined
      } else {
        draft.mode = 'xpath'
      }
    })
  })
}
