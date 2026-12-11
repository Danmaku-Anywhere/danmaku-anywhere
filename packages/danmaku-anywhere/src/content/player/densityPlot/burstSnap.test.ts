import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { describe, expect, it } from 'vitest'
import {
  findBurstOnsets,
  offsetForNearestBurst,
  snapOffsetToBurst,
} from '@/content/player/densityPlot/burstSnap'
import { computeDensityBins } from '@/content/player/densityPlot/computeDensityBins'

function c(t: number): CommentEntity {
  return { p: `${t},1,16777215,x`, m: 'x' } as CommentEntity
}

function episode(): CommentEntity[] {
  const comments: CommentEntity[] = []
  for (let t = 0; t < 120; t += 2) {
    comments.push(c(t + 0.5))
  }
  for (let i = 0; i < 40; i++) {
    comments.push(c(24 + (i / 40) * 2.2))
  }
  for (let i = 0; i < 40; i++) {
    comments.push(c(74 + (i / 40) * 2.2))
  }
  return comments
}

describe('findBurstOnsets', () => {
  it('anchors each burst at its first comments, not its peak', () => {
    const comments = episode()
    const onsets = findBurstOnsets(
      comments,
      computeDensityBins(comments, 120, 1),
      1
    )
    expect(onsets).toHaveLength(2)
    expect(onsets[0]).toBeCloseTo(24.2, 0)
    expect(onsets[1]).toBeCloseTo(74.2, 0)
  })

  it('finds nothing in an even spread of comments', () => {
    const comments = Array.from({ length: 60 }, (_, i) => c(i * 2))
    expect(
      findBurstOnsets(comments, computeDensityBins(comments, 120, 1), 1)
    ).toEqual([])
  })
})

describe('snapOffsetToBurst', () => {
  it('moves a burst within tolerance onto the playhead', () => {
    expect(snapOffsetToBurst(5600, [24.2], 30.2, 0.7)).toEqual({
      offsetMs: 6000,
      snapped: true,
    })
  })

  it('leaves the offset alone when no burst is close', () => {
    expect(snapOffsetToBurst(3000, [24.2], 30.2, 0.7)).toEqual({
      offsetMs: 3000,
      snapped: false,
    })
  })

  it('picks the burst nearest the playhead', () => {
    expect(snapOffsetToBurst(0, [24, 29.5], 30, 1)).toEqual({
      offsetMs: 500,
      snapped: true,
    })
  })
})

describe('offsetForNearestBurst', () => {
  it('returns the offset that starts the nearest burst on the playhead', () => {
    expect(offsetForNearestBurst(0, [24.2, 74.2], 30.2, 20)).toBe(6000)
  })

  it('returns null when no burst is in range', () => {
    expect(offsetForNearestBurst(0, [74.2], 30.2, 20)).toBeNull()
  })
})
