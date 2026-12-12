import type { DensityPoint } from '@/content/player/densityPlot/types'

/**
 * Times of the bursts in `data`: points at least `minValue` high that no
 * point within `radius` seconds tops. On a flat top the earliest point wins.
 */
export function densityPeaks(
  data: DensityPoint[],
  radius: number,
  minValue: number
): number[] {
  const peaks: number[] = []
  let lo = 0
  let hi = 0
  for (let i = 0; i < data.length; i++) {
    const point = data[i]
    while (data[lo].time < point.time - radius) {
      lo++
    }
    while (hi + 1 < data.length && data[hi + 1].time <= point.time + radius) {
      hi++
    }
    if (point.value < minValue) {
      continue
    }
    let isPeak = true
    for (let j = lo; j <= hi && isPeak; j++) {
      const other = data[j].value
      isPeak = other < point.value || (other === point.value && j >= i)
    }
    if (isPeak) {
      peaks.push(point.time)
    }
  }
  return peaks
}
