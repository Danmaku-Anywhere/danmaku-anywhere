import { describe, expect, it } from 'vitest'
import {
  offsetScrubRate,
  startOffsetScrub,
} from '@/content/player/densityPlot/scrubOffset'

function drag(
  startOffset: number,
  dx: number,
  width: number,
  duration: number
) {
  return startOffsetScrub(0, startOffset, () => ({ width, duration })).move(
    dx,
    'normal'
  )
}

describe('startOffsetScrub', () => {
  it('maps a drag to the video time it covers', () => {
    expect(drag(0, 100, 1000, 600)).toBe(60000)
    expect(drag(2000, -50, 1000, 600)).toBe(-28000)
  })

  it('snaps to 10 ms steps', () => {
    expect(drag(0, 1, 1000, 1.234)).toBe(0)
    expect(drag(0, 10, 1000, 1.234)).toBe(10)
  })

  it('stays within the limit the settings page allows', () => {
    expect(drag(0, 1000, 1000, 1000)).toBe(100000)
    expect(drag(0, -1000, 1000, 1000)).toBe(-100000)
  })

  it('keeps the offset when the bar has no size or the video no duration', () => {
    expect(drag(500, 100, 0, 600)).toBe(500)
    expect(drag(500, 100, 1000, Number.NaN)).toBe(500)
  })

  it('moves at the style page rate while fine', () => {
    const scrub = startOffsetScrub(0, 0, () => ({ width: 1000, duration: 600 }))
    expect(scrub.move(20, 'fine')).toBe(100)
  })
})

describe('offsetScrubRate', () => {
  it('ignores the timeline while fine', () => {
    expect(offsetScrubRate(0, Number.NaN, 'fine')).toEqual({
      perPixel: 5,
      quantum: 10,
    })
  })
})
