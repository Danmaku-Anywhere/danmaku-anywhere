export const OFFSET_LIMIT_MS = 100000

export function clampOffset(value: number): number {
  return Math.max(-OFFSET_LIMIT_MS, Math.min(OFFSET_LIMIT_MS, value))
}

export function formatOffset(value: number): string {
  const sign = value > 0 ? '+' : ''
  if (Math.abs(value) >= 1000) {
    const seconds = Number.parseFloat((value / 1000).toFixed(3)).toString()
    return `${sign}${seconds}s`
  }
  return `${sign}${value}ms`
}

/** The style page's offset scrubber steps, shared with the in-video controls. */
export const OFFSET_STEPS = { step: 10, fastStep: 100, slowStep: 1 }
