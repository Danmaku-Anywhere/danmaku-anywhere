import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { describe, expect, it } from 'vitest'
import {
  computeDensityBins,
  densityBinSize,
} from '@/content/player/densityPlot/computeDensityBins'

function c(time: number, text = 'x'): CommentEntity {
  return {
    p: `${time},1,16777215`,
    m: text,
  }
}

describe('computeDensityBins', () => {
  it('returns empty for invalid duration', () => {
    expect(computeDensityBins([], Number.NaN, 30)).toEqual([])
  })

  it('bins comments by 30s and normalizes', () => {
    const comments = [c(5), c(10), c(15), c(35), c(40), c(95)]

    const bins = computeDensityBins(comments, 180, 30)

    expect(bins.map((b) => b.time)).toEqual([15, 45, 75, 105, 135, 165])
    const values = bins.map((b) => b.value)
    expect(values[0]).toBe(1)
    expect(values[1]).toBeCloseTo(2 / 3)
    expect(values[2]).toBe(0)
    expect(values[3]).toBeCloseTo(1 / 3)
    expect(values.slice(4)).toEqual([0, 0])
  })

  it('keeps comments past the end of the video so an offset can bring them into view', () => {
    const bins = computeDensityBins([c(5), c(125)], 100, 10)
    expect(bins).toHaveLength(13)
    expect(bins[12]).toEqual({ time: 125, value: 1 })
  })
})

describe('densityBinSize', () => {
  it('keeps bins short enough to line a peak up with the video', () => {
    expect(densityBinSize(60)).toBe(1)
    expect(densityBinSize(24 * 60)).toBeCloseTo(2.4)
    expect(densityBinSize(3 * 60 * 60)).toBe(10)
  })
})
