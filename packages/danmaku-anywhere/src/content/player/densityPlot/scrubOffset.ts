import { clampOffset } from '@/common/options/danmakuOptions/formatOffset'

const OFFSET_STEP_MS = 10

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
