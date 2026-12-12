export type ScrubSpeed = 'normal' | 'fast' | 'fine'

export interface ScrubRate {
  /** How much the value changes for each pixel the pointer moves. */
  perPixel: number
  /** The value moves in whole multiples of this. */
  quantum: number
}

export interface ScrubSteps {
  step: number
  fastStep: number
  slowStep: number
}

export const PIXELS_PER_STEP = 2

/** Shift scrubs fast and Alt (Option on a Mac) scrubs fine. */
export function scrubSpeed(event: {
  shiftKey: boolean
  altKey: boolean
}): ScrubSpeed {
  if (event.altKey) {
    return 'fine'
  }
  if (event.shiftKey) {
    return 'fast'
  }
  return 'normal'
}

/** One step every two pixels, at the step size the speed picks. */
export function stepRate(steps: ScrubSteps, speed: ScrubSpeed): ScrubRate {
  const amounts: Record<ScrubSpeed, number> = {
    normal: steps.step,
    fast: steps.fastStep,
    fine: steps.slowStep,
  }
  const amount = amounts[speed]
  return { perPixel: amount / PIXELS_PER_STEP, quantum: amount }
}

/**
 * One drag of a number. When the speed changes mid-drag, the value carries on
 * from where it is instead of jumping to what the whole drag would give at
 * the new speed.
 */
export class ScrubDrag {
  private anchorX: number
  private anchorValue: number
  private lastX: number
  private speed: ScrubSpeed = 'normal'
  private current: number

  constructor(
    startX: number,
    startValue: number,
    private readonly rate: (speed: ScrubSpeed) => ScrubRate,
    private readonly clamp: (value: number) => number = (value) => value
  ) {
    this.anchorX = startX
    this.lastX = startX
    this.anchorValue = startValue
    this.current = startValue
  }

  move(x: number, speed: ScrubSpeed): number {
    if (speed !== this.speed) {
      this.speed = speed
      this.anchorX = this.lastX
      this.anchorValue = this.current
    }
    this.lastX = x
    const { perPixel, quantum } = this.rate(speed)
    if (!Number.isFinite(perPixel) || quantum <= 0) {
      return this.current
    }
    const delta =
      Math.round(((x - this.anchorX) * perPixel) / quantum) * quantum
    this.current = this.clamp(this.anchorValue + delta)
    return this.current
  }
}
