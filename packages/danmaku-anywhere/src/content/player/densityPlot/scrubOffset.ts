import { clampOffset } from '@/common/options/danmakuOptions/formatOffset'

export interface OffsetStepKeys {
  shiftKey: boolean
  altKey: boolean
}

const OFFSET_STEP_MS = 10
const FAST_STEP_MS = 100
const SLOW_STEP_MS = 1

export function offsetStep({ shiftKey, altKey }: OffsetStepKeys): number {
  if (altKey) {
    return SLOW_STEP_MS
  }
  if (shiftKey) {
    return FAST_STEP_MS
  }
  return OFFSET_STEP_MS
}

/**
 * The offset after dragging the density curve `dx` pixels on a bar `width`
 * pixels wide that spans `duration` seconds of video.
 */
export function scrubOffset(
  startOffsetMs: number,
  dx: number,
  width: number,
  duration: number
): number {
  if (width <= 0 || !Number.isFinite(duration) || duration <= 0) {
    return startOffsetMs
  }
  const deltaMs = (dx / width) * duration * 1000
  const snapped = Math.round(deltaMs / OFFSET_STEP_MS) * OFFSET_STEP_MS
  return clampOffset(startOffsetMs + snapped)
}
