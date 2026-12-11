import { describe, expect, it } from 'vitest'
import {
  offsetStep,
  scrubOffset,
} from '@/content/player/densityPlot/scrubOffset'

describe('scrubOffset', () => {
  it('maps a drag to the video time it covers', () => {
    expect(scrubOffset(0, 100, 1000, 600)).toBe(60000)
    expect(scrubOffset(2000, -50, 1000, 600)).toBe(-28000)
  })

  it('snaps to 10 ms steps', () => {
    expect(scrubOffset(0, 1, 1000, 1.234)).toBe(0)
    expect(scrubOffset(0, 10, 1000, 1.234)).toBe(10)
  })

  it('stays within the limit the settings page allows', () => {
    expect(scrubOffset(0, 1000, 1000, 1000)).toBe(100000)
    expect(scrubOffset(0, -1000, 1000, 1000)).toBe(-100000)
  })

  it('keeps the offset when the bar has no size or the video no duration', () => {
    expect(scrubOffset(500, 100, 0, 600)).toBe(500)
    expect(scrubOffset(500, 100, 1000, Number.NaN)).toBe(500)
  })
})

describe('offsetStep', () => {
  it('matches the settings scrubber steps', () => {
    expect(offsetStep({ shiftKey: false, altKey: false })).toBe(10)
    expect(offsetStep({ shiftKey: true, altKey: false })).toBe(100)
    expect(offsetStep({ shiftKey: false, altKey: true })).toBe(1)
  })
})
