import { describe, expect, it } from 'vitest'
import { densityPeaks } from '@/content/player/densityPlot/densityPeaks'

function series(values: number[]) {
  return values.map((value, i) => ({ time: i, value }))
}

describe('densityPeaks', () => {
  it('finds each burst that tops its neighbourhood', () => {
    const data = series([0, 0.2, 0.9, 0.3, 0, 0, 0, 0.1, 0.6, 0.2])
    expect(densityPeaks(data, 2, 0.3)).toEqual([2, 8])
  })

  it('skips bumps below the minimum', () => {
    const data = series([0, 0.2, 0, 0, 0, 0.8, 0])
    expect(densityPeaks(data, 1, 0.3)).toEqual([5])
  })

  it('keeps only the tallest point within the radius', () => {
    const data = series([0, 0.5, 0.1, 0.7, 0])
    expect(densityPeaks(data, 2, 0.3)).toEqual([3])
  })

  it('marks a flat top once, at its start', () => {
    const data = series([0, 0.6, 0.6, 0.6, 0])
    expect(densityPeaks(data, 2, 0.3)).toEqual([1])
  })

  it('returns nothing for no data', () => {
    expect(densityPeaks([], 2, 0.3)).toEqual([])
  })
})
