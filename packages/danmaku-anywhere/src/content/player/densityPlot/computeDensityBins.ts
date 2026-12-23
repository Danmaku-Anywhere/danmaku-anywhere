import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import type { DensityPoint } from '@/content/player/densityPlot/types'

const TARGET_BIN_COUNT = 600

export function densityBinSize(duration: number): number {
  return Math.min(10, Math.max(1, duration / TARGET_BIN_COUNT))
}

export function computeDensityBins(
  comments: CommentEntity[],
  duration: number,
  binSizeSec = 10,
  startSec = 0
): DensityPoint[] {
  if (!Number.isFinite(duration) || duration <= 0) {
    return []
  }
  const times: number[] = []
  let end = duration
  for (const c of comments) {
    const [timeStr] = c.p.split(',')
    const t = Number.parseFloat(timeStr) - startSec
    if (!Number.isFinite(t) || t < 0) {
      continue
    }
    times.push(t)
    end = Math.max(end, t)
  }

  const binSize = Math.max(1, binSizeSec)
  const binCount = Math.max(1, Math.ceil(end / binSize))
  const counts = new Array<number>(binCount).fill(0)
  for (const t of times) {
    const idx = Math.min(binCount - 1, Math.floor(t / binSize))
    counts[idx] += 1
  }

  const maxCount = counts.reduce((m, v) => (v > m ? v : m), 0) || 1

  return counts.map((cnt, i) => {
    const time = Math.min(end, i * binSize + binSize / 2)
    const value = cnt / maxCount
    return { time, value }
  })
}
