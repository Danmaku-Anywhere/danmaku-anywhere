import { OFFSET_STEPS } from '@/common/options/danmakuOptions/formatOffset'
import {
  ScrubDrag,
  type ScrubRate,
  type ScrubSpeed,
  stepRate,
} from '@/common/scrub/ScrubDrag'

/** Where an offset change goes: shown at once with `preview`, kept with `commit`. */
export interface OffsetTarget {
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
}

/** The width in px of the timeline a gesture moves across, and the seconds it spans. */
type Timeline = () => { width: number; duration: number }

export function applyOffset(target: OffsetTarget, offsetMs: number) {
  if (offsetMs === target.getOffset()) {
    return
  }
  target.preview(offsetMs)
  target.commit(offsetMs)
}

/**
 * How a drag across a timeline `width` px wide that spans `duration` seconds
 * changes the offset. Normally the curve follows the pointer; a fine drag
 * moves at the style page's scrubber rate instead.
 */
export function offsetScrubRate(
  width: number,
  duration: number,
  speed: ScrubSpeed
): ScrubRate {
  if (speed === 'fine') {
    return stepRate(OFFSET_STEPS, 'normal')
  }
  if (width <= 0 || !Number.isFinite(duration) || duration <= 0) {
    return { perPixel: Number.NaN, quantum: OFFSET_STEPS.step }
  }
  return { perPixel: (duration * 1000) / width, quantum: OFFSET_STEPS.step }
}

/**
 * One continuous change of the offset, such as a run of arrow key presses.
 * Changes are previewed at most once a frame, and the result is committed
 * once, when the gesture finishes having changed the offset.
 */
export class OffsetGesture {
  protected readonly startOffset: number
  private frame: number | undefined
  private next: number | null = null

  constructor(private readonly target: OffsetTarget) {
    this.startOffset = target.getOffset()
  }

  set(offsetMs: number) {
    this.next = offsetMs
    this.frame ??= requestAnimationFrame(() => this.flush())
  }

  finish() {
    this.flush()
    const offset = this.target.getOffset()
    if (offset !== this.startOffset) {
      this.target.commit(offset)
    }
  }

  /** Puts the offset back where the gesture found it, saving nothing. */
  cancel() {
    this.set(this.startOffset)
    this.flush()
  }

  private flush() {
    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame)
      this.frame = undefined
    }
    const next = this.next
    this.next = null
    if (next !== null && next !== this.target.getOffset()) {
      this.target.preview(next)
    }
  }
}

/** An offset gesture that follows a pointer or a swipe across a timeline. */
export class OffsetScrub extends OffsetGesture {
  private readonly scrub: ScrubDrag

  constructor(target: OffsetTarget, startX: number, timeline: Timeline) {
    super(target)
    this.scrub = new ScrubDrag(startX, this.startOffset, (speed) => {
      const { width, duration } = timeline()
      return offsetScrubRate(width, duration, speed)
    })
  }

  move(x: number, speed: ScrubSpeed) {
    this.set(this.scrub.move(x, speed))
  }
}
