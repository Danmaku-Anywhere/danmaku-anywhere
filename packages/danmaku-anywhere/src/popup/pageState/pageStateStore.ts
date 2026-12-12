import type { z } from 'zod'

// Values restored from storage are kept as they were stored and validated
// only when a page reads them, because the store cannot know each key's shape.
const values = new Map<string, unknown>()
const listeners = new Set<() => void>()

export function getPageState(): Record<string, unknown> {
  return Object.fromEntries(values)
}

export function replacePageState(record: Record<string, unknown>): void {
  values.clear()
  for (const [key, value] of Object.entries(record)) {
    values.set(key, value)
  }
  notify()
}

export function readPageValue<T>(
  key: string,
  schema: z.ZodType<T>,
  initial: T
): T {
  return parseOr(values.get(key), schema, initial)
}

export function writePageValue(key: string, value: unknown): void {
  if (Object.is(values.get(key), value)) {
    return
  }
  values.set(key, value)
  notify()
}

export function getRawPageValue(key: string): unknown {
  return values.get(key)
}

export function subscribePageState(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function parseOr<T>(raw: unknown, schema: z.ZodType<T>, initial: T): T {
  if (raw === undefined) {
    return initial
  }
  const result = schema.safeParse(raw)
  if (!result.success) {
    return initial
  }
  return result.data
}

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}
