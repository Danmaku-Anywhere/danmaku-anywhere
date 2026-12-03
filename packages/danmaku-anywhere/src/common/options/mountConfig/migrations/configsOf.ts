import type { PrevOptions } from '@/common/options/optionsService/types'

// An entry that is not an object holds nothing to keep, so it is dropped.
// Anything else a step cannot handle fails the upgrade and keeps the store.
export function configsOf(data: PrevOptions): PrevOptions[] {
  if (!Array.isArray(data)) {
    throw new Error('Stored mount configs are not a list')
  }
  return data.filter((config: PrevOptions) => {
    return typeof config === 'object' && config !== null
  })
}
