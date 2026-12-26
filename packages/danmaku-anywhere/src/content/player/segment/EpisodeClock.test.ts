import { describe, expect, it } from 'vitest'
import { EpisodeClock } from './EpisodeClock'

describe('EpisodeClock', () => {
  it('shifts episode time by the offset', () => {
    const clock = new EpisodeClock()
    clock.setOffset(20_000)

    expect(clock.toEpisodeTime(65)).toBe(45)
    expect(clock.toVideoTime(60)).toBe(80)
    expect(clock.danmakuDelayMs).toBe(20_000)
  })

  it('leaves the offset out while segmented', () => {
    const clock = new EpisodeClock()
    clock.setOffset(20_000)
    clock.setSegment({ startSec: 180, overlapSec: 0 })

    expect(clock.toEpisodeTime(10)).toBe(190)
    expect(clock.toVideoTime(190)).toBe(10)

    clock.setSegment(null)
    expect(clock.toVideoTime(60)).toBe(80)
  })
})
