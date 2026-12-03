// Copies are appended, never replaced, so a store reset twice still has the
// data from before the first, until it is among the oldest past
// MAX_RECOVERY_COPIES.
export interface OptionsRecoveryCopy {
  id: string
  store: string
  savedAt: number
  envelope: unknown
}

export const OPTIONS_RECOVERY_KEY = 'optionsRecovery'

export const MAX_RECOVERY_COPIES = 20

export function recoveryFileName(copy: OptionsRecoveryCopy): string {
  const time = new Date(copy.savedAt).toISOString().replaceAll(':', '-')
  return `danmaku-anywhere-${copy.store}-recovery-${time}.json`
}
