import { describe, expect, it } from 'vitest'
import { buildDensityAreaPath } from '@/content/player/densityPlot/buildDensityAreaPath'

describe('buildDensityAreaPath', () => {
  it('returns empty for invalid args', () => {
    expect(buildDensityAreaPath([], 100, 20, 60)).toBe('')
    expect(buildDensityAreaPath([{ time: 10, value: 0.5 }], 0, 20, 60)).toBe('')
    expect(buildDensityAreaPath([{ time: 10, value: 0.5 }], 100, 0, 60)).toBe(
      ''
    )
    expect(buildDensityAreaPath([{ time: 10, value: 0.5 }], 100, 20, 0)).toBe(
      ''
    )
  })

  it('pads the area to the baseline at both ends and peaks at the top', () => {
    const d = buildDensityAreaPath(
      [
        { time: 0, value: 0 },
        { time: 30, value: 1 },
        { time: 60, value: 0 },
      ],
      120,
      20,
      60
    )
    expect(d.startsWith('M0,20')).toBe(true)
    expect(d).toContain('60,0')
    expect(d).toContain('L120,20')
    expect(d.endsWith('0,20Z')).toBe(true)
  })
})
