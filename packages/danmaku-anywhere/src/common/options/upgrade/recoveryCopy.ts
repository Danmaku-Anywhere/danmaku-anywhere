// What an option store held when the user chose to reset it. Copies are kept
// in storage.local under OPTIONS_RECOVERY_KEY, oldest first, and never
// replaced, so a store reset twice still has the data from before the first.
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
