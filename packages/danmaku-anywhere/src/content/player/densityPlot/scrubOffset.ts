import {
  clampOffset,
  OFFSET_STEPS,
} from '@/common/options/danmakuOptions/formatOffset'
import {
  ScrubDrag,
  type ScrubRate,
  type ScrubSpeed,
  stepRate,
} from '@/common/scrub/ScrubDrag'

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

export function startOffsetScrub(
  startX: number,
  startOffsetMs: number,
  timeline: () => { width: number; duration: number }
) {
  return new ScrubDrag(
    startX,
    startOffsetMs,
    (speed) => {
      const { width, duration } = timeline()
      return offsetScrubRate(width, duration, speed)
    },
    clampOffset
  )
}
