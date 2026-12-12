import { useCallback, useMemo, useSyncExternalStore } from 'react'
import type { z } from 'zod'
import {
  getRawPageValue,
  parseOr,
  subscribePageState,
  writePageValue,
} from './pageStateStore'

/**
 * Like useState, but the value is saved with the popup when it closes and
 * comes back if it reopens within the restore window. Pass a schema and
 * initial value that stay the same across renders.
 */
export function usePopupState<T>(
  key: string,
  schema: z.ZodType<T>,
  initial: T
): [T, (value: T) => void] {
  const raw = useSyncExternalStore(subscribePageState, () =>
    getRawPageValue(key)
  )
  const value = useMemo(
    () => parseOr(raw, schema, initial),
    [raw, schema, initial]
  )
  const setValue = useCallback(
    (next: T) => {
      writePageValue(key, next)
    },
    [key]
  )
  return [value, setValue]
}
