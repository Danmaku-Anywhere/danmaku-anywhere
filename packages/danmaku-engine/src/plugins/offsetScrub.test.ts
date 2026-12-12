import { describe, expect, it } from 'vitest'
import {
  OffsetScrub,
  type ScrubDanmaku,
  type ScrubManager,
} from './offsetScrub'

/**
 * Dragging the time offset moves each danmaku on screen to the progress the
 * new offset gives it, drops on release the ones it puts outside their run,
 * and puts everything back if the drag is abandoned.
 */

const DURATION_MS = 5000

class FakeDanmaku implements ScrubDanmaku {
  moving = true
  destroyed = false
  paused = false
  placed: number[] = []

  constructor(private progress: number) {}

  getProgress() {
    return this.progress
  }

  setProgress(progress: number) {
    this.progress = progress
    this.placed.push(progress)
  }

  actualDuration() {
    return DURATION_MS
  }

  pause() {
    this.paused = true
  }

  async destroy() {
    this.destroyed = true
  }
}

function setup(danmaku: FakeDanmaku[]) {
  const manager: ScrubManager & { frozen: boolean } = {
    frozen: false,
    freeze() {
      manager.frozen = true
    },
    each(fn) {
      for (const each of danmaku) {
        fn(each)
      }
    },
  }
  return { manager, scrub: new OffsetScrub(manager) }
}

describe('OffsetScrub', () => {
  it('moves danmaku back through their run as the offset grows', () => {
    const danmaku = new FakeDanmaku(0.5)
    const { manager, scrub } = setup([danmaku])

    scrub.begin(60, 0)
    expect(manager.frozen).toBe(true)

    scrub.update(60, 1)
    expect(danmaku.getProgress()).toBeCloseTo(0.3)
  })

  it('keeps danmaku moving with the video while the offset holds still', () => {
    const danmaku = new FakeDanmaku(0.2)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(61, 0)
    expect(danmaku.getProgress()).toBeCloseTo(0.4)
  })

  it('places danmaku outside their run while the drag lasts', () => {
    const danmaku = new FakeDanmaku(0.1)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(60, 1)
    expect(danmaku.getProgress()).toBeCloseTo(-0.1)
    expect(danmaku.destroyed).toBe(false)
  })

  it('destroys on release the danmaku the final offset puts outside their run', () => {
    const kept = new FakeDanmaku(0.5)
    const dropped = new FakeDanmaku(0.9)
    const { scrub } = setup([kept, dropped])

    scrub.begin(60, 0)
    const result = scrub.finish(60, -1)
    expect(result).toEqual([kept])
    expect(kept.getProgress()).toBeCloseTo(0.7)
    expect(dropped.destroyed).toBe(true)
  })

  it('puts danmaku back where the drag found them when it is abandoned', () => {
    const danmaku = new FakeDanmaku(0.4)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(60, 2)
    scrub.clear()
    expect(danmaku.getProgress()).toBeCloseTo(0.4)
  })

  it('leaves danmaku that are not moving yet alone', () => {
    const waiting = new FakeDanmaku(0)
    waiting.moving = false
    const { scrub } = setup([waiting])

    scrub.begin(60, 0)
    scrub.update(60, 1)
    expect(waiting.placed).toEqual([])
  })
})
