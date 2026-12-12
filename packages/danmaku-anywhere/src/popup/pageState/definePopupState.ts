import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { z } from 'zod'
import {
  getRawPageValue,
  subscribePageState,
  writePageValue,
} from './pageStateStore'

/**
 * Declares a page's state that is saved with the popup when it closes and
 * comes back if it reopens within the restore window. Give every field a
 * `.catch(<default>)`: it supplies the starting value and replaces a stored
 * value that no longer fits, without touching the other fields.
 */
export function definePopupState<Shape extends z.core.$ZodShape>(
  name: string,
  shape: Shape
) {
  type State = z.output<z.ZodObject<Shape>>
  const fieldsSchema = z.object(shape)
  const initial: State = fieldsSchema.parse({})
  const schema = fieldsSchema.catch(initial)

  function read(raw: unknown): State {
    return schema.parse(raw ?? {})
  }

  return function usePageState(): [State, (patch: Partial<State>) => void] {
    const raw = useSyncExternalStore(subscribePageState, () =>
      getRawPageValue(name)
    )
    const state = useMemo(() => read(raw), [raw])
    const update = useCallback((patch: Partial<State>) => {
      writePageValue(name, { ...read(getRawPageValue(name)), ...patch })
    }, [])
    return [state, update]
  }
}
