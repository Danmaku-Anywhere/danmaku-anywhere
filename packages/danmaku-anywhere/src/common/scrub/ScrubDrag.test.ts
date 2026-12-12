import { describe, expect, it } from 'vitest'
import { ScrubDrag, scrubSpeed, stepRate } from '@/common/scrub/ScrubDrag'

const steps = { step: 10, fastStep: 100, slowStep: 1 }

describe('ScrubDrag', () => {
  it('moves one step every two pixels', () => {
    const drag = new ScrubDrag(0, 0, (speed) => stepRate(steps, speed))
    expect(drag.move(20, 'normal')).toBe(100)
    expect(drag.move(-4, 'normal')).toBe(-20)
  })

  it('uses the fast and fine steps', () => {
    expect(
      new ScrubDrag(0, 0, (speed) => stepRate(steps, speed)).move(20, 'fast')
    ).toBe(1000)
    expect(
      new ScrubDrag(0, 0, (speed) => stepRate(steps, speed)).move(20, 'fine')
    ).toBe(10)
  })

  it('carries on from the current value when the speed changes', () => {
    const drag = new ScrubDrag(0, 0, (speed) => stepRate(steps, speed))
    drag.move(20, 'normal')
    expect(drag.move(20, 'fine')).toBe(100)
    expect(drag.move(30, 'fine')).toBe(105)
    expect(drag.move(40, 'normal')).toBe(155)
  })

  it('rounds to the quantum and clamps', () => {
    const drag = new ScrubDrag(
      0,
      0,
      () => ({ perPixel: 1.234, quantum: 10 }),
      (value) => Math.min(value, 50)
    )
    expect(drag.move(12, 'normal')).toBe(10)
    expect(drag.move(100, 'normal')).toBe(50)
  })

  it('holds still when the rate is unknown', () => {
    const drag = new ScrubDrag(0, 500, () => ({
      perPixel: Number.NaN,
      quantum: 10,
    }))
    expect(drag.move(100, 'normal')).toBe(500)
  })
})

describe('scrubSpeed', () => {
  it('reads Shift as fast and Alt as fine', () => {
    expect(scrubSpeed({ shiftKey: false, altKey: false })).toBe('normal')
    expect(scrubSpeed({ shiftKey: true, altKey: false })).toBe('fast')
    expect(scrubSpeed({ shiftKey: true, altKey: true })).toBe('fine')
  })
})
