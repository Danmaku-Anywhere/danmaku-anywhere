import { describe, expect, it } from 'vitest'
import { SkipTarget } from './SkipTarget'

function target(startTime: number, endTime: number) {
  return new SkipTarget({ startTime, endTime })
}

describe('SkipTarget', () => {
  it('normalizes reversed start and end times', () => {
    const t = target(30, 10)

    expect([t.startTime, t.endTime]).toEqual([10, 30])
  })

  it.each([
    [10, true],
    [15, true],
    [20, true],
    [9.99, false],
    [20.01, false],
  ])('isInRange(%s) on [10, 20] is %s', (time, expected) => {
    expect(target(10, 20).isInRange(time)).toBe(expected)
  })

  it.each([
    ['overlapping', [15, 25], true],
    ['contained', [12, 18], true],
    ['identical', [10, 20], true],
    ['touching at the end', [20, 30], true],
    ['zero-duration inside', [15, 15], true],
    ['before', [0, 9], false],
    ['after by a tiny gap', [20.001, 30], false],
  ] as const)(
    'intersects a %s range in both directions: %s',
    (_, [start, end], expected) => {
      const a = target(10, 20)
      const b = target(start, end)

      expect(a.intersects(b)).toBe(expected)
      expect(b.intersects(a)).toBe(expected)
    }
  )

  it.each([
    ['overlapping', [15, 25], [10, 25]],
    ['touching', [20, 30], [10, 30]],
    ['contained', [12, 18], [10, 20]],
    ['containing', [5, 25], [5, 25]],
  ] as const)(
    'merges with a %s range to the union',
    (_, [start, end], expected) => {
      const a = target(10, 20)

      a.mergeWith(target(start, end))

      expect([a.startTime, a.endTime]).toEqual(expected)
    }
  )
})
