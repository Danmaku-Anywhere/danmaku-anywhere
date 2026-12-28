const DEFAULT_WAIT_MS = 10 * 60_000
const MAX_WAIT_MS = 24 * 60 * 60_000

/** How long a Retry-After header asks to wait, at most a day. */
export function retryAfterMs(
  retryAfter: string | undefined,
  now: number
): number {
  const text = retryAfter?.trim() ?? ''
  const wait = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now
  if (Number.isNaN(wait)) {
    return DEFAULT_WAIT_MS
  }
  return Math.min(Math.max(wait, 0), MAX_WAIT_MS)
}
