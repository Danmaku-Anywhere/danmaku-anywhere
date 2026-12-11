import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import type { DensityPoint } from '@/content/player/densityPlot/types'

const PEAK_OVER_MEAN = 2.2

function commentTimes(comments: CommentEntity[]): number[] {
  const times: number[] = []
  for (const c of comments) {
    const t = Number.parseFloat(c.p.split(',')[0])
    if (Number.isFinite(t) && t >= 0) {
      times.push(t)
    }
  }
  return times.sort((a, b) => a - b)
}

/**
 * Where each burst of comments starts, in danmaku time. A burst is a reaction
 * that peaks a second or two after the moment it belongs to, so a burst is
 * anchored at its first comments (the 10th percentile of the comments around
 * the peak), not at the peak.
 */
export function findBurstOnsets(
  comments: CommentEntity[],
  bins: DensityPoint[],
  binSize: number
): number[] {
  if (bins.length < 3) {
    return []
  }
  const mean = bins.reduce((sum, b) => sum + b.value, 0) / bins.length
  const times = commentTimes(comments)
  const onsets: number[] = []
  for (let i = 1; i < bins.length - 1; i++) {
    const { time, value } = bins[i]
    if (
      value <= mean * PEAK_OVER_MEAN ||
      value <= bins[i - 1].value ||
      value < bins[i + 1].value
    ) {
      continue
    }
    const near = times.filter(
      (t) => t >= time - binSize / 2 - 3 && t <= time + binSize / 2
    )
    if (near.length > 0) {
      onsets.push(near[Math.floor(near.length * 0.1)])
    }
  }
  return onsets
}

/**
 * Pulls the offset so that a burst lands on the playhead when one is within
 * `toleranceSec` of it.
 */
export function snapOffsetToBurst(
  offsetMs: number,
  onsets: number[],
  currentTime: number,
  toleranceSec: number
): { offsetMs: number; snapped: boolean } {
  let best: number | null = null
  let snappedOffset = offsetMs
  for (const onset of onsets) {
    const distance = Math.abs(onset + offsetMs / 1000 - currentTime)
    if (distance <= toleranceSec && (best === null || distance < best)) {
      best = distance
      snappedOffset = Math.round((currentTime - onset) * 100) * 10
    }
  }
  return { offsetMs: snappedOffset, snapped: best !== null }
}

/**
 * The burst closest to the playhead within `rangeSec`, as the offset that
 * would start it on the playhead.
 */
export function offsetForNearestBurst(
  offsetMs: number,
  onsets: number[],
  currentTime: number,
  rangeSec: number
): number | null {
  const { offsetMs: next, snapped } = snapOffsetToBurst(
    offsetMs,
    onsets,
    currentTime,
    rangeSec
  )
  return snapped ? next : null
}
