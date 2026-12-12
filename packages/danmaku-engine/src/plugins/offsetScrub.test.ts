import type { Danmaku, Manager } from '@mr-quin/danmu'
import { describe, expect, it } from 'vitest'
import type { ParsedComment } from '../parser'
import { OffsetScrub } from './offsetScrub'

/**
 * Dragging the time offset moves the danmaku already on screen to where the
 * new offset puts them, hides the ones it pushes off screen, and on release
 * leaves each one paused at a progress that danmu resumes from.
 */

const DURATION_MS = 5000
const WIDTH = 1000

let clock = 0

// Mirrors how danmu derives a scrolling danmaku's progress from its recorder.
class FakeDanmaku {
  type = 'facile' as const
  direction = 'right' as const
  moving = true
  paused = false
  destroyed = false
  styles: Record<string, string> = {}
  recorder = { startTime: 0, pauseTime: 0, prevPauseTime: 0 }
  _options: { progress?: number }

  constructor(percent: number, progress = 0) {
    this._options = { progress }
    this.recorder.startTime = clock - (percent - progress) * DURATION_MS
  }

  actualDuration() {
    return DURATION_MS
  }

  _summaryWidth() {
    return WIDTH
  }

  _getMovePercent() {
    const { pauseTime, startTime, prevPauseTime } = this.recorder
    const current = this.paused ? prevPauseTime : clock
    const percent = (current - startTime - pauseTime) / DURATION_MS
    const progress = this._options.progress ?? 0
    return progress > 0 ? percent + progress : percent
  }

  pause() {
    if (!this.moving || this.paused) {
      return
    }
    this.paused = true
    this.recorder.prevPauseTime = clock
  }

  setStyle(key: string, value: string) {
    this.styles[key] = value
  }

  async destroy() {
    this.destroyed = true
  }
}

function setup(danmaku: FakeDanmaku[]) {
  const manager = {
    frozen: false,
    freeze() {
      manager.frozen = true
      for (const each of danmaku) {
        each.pause()
      }
    },
    each(fn: (danmaku: Danmaku<ParsedComment>) => void) {
      for (const each of danmaku) {
        fn(each as unknown as Danmaku<ParsedComment>)
      }
    },
  }
  const scrub = new OffsetScrub(manager as unknown as Manager<ParsedComment>)
  return { manager, scrub }
}

describe('OffsetScrub', () => {
  it('moves danmaku back across the screen as the offset grows', () => {
    clock = 10_000
    const danmaku = new FakeDanmaku(0.5)
    const { manager, scrub } = setup([danmaku])

    scrub.begin(60, 0)
    expect(manager.frozen).toBe(true)

    scrub.update(60, 1)
    expect(danmaku._getMovePercent()).toBeCloseTo(0.3)
    expect(danmaku.styles.transform).toBe('translateX(-300px)')
    expect(danmaku.styles.display).toBe('')
  })

  it('keeps danmaku moving with the video while the offset holds still', () => {
    clock = 10_000
    const danmaku = new FakeDanmaku(0.2)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(61, 0)
    expect(danmaku._getMovePercent()).toBeCloseTo(0.4)
  })

  it('hides danmaku the offset pushes off screen and shows them again', () => {
    clock = 10_000
    const danmaku = new FakeDanmaku(0.1)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(60, 1)
    expect(danmaku.styles.display).toBe('none')

    scrub.update(60, 0.2)
    expect(danmaku.styles.display).toBe('')
  })

  it('accounts for the progress a danmaku was pushed with', () => {
    clock = 10_000
    const danmaku = new FakeDanmaku(0.6, 0.4)
    const { scrub } = setup([danmaku])

    scrub.begin(60, 0)
    scrub.update(60, -1)
    expect(danmaku._getMovePercent()).toBeCloseTo(0.8)
  })

  it('destroys on release the danmaku the final offset puts off screen', () => {
    clock = 10_000
    const kept = new FakeDanmaku(0.5)
    const dropped = new FakeDanmaku(0.9)
    const { scrub } = setup([kept, dropped])

    scrub.begin(60, 0)
    scrub.finish(60, -1)
    expect(kept.destroyed).toBe(false)
    expect(kept._getMovePercent()).toBeCloseTo(0.7)
    expect(dropped.destroyed).toBe(true)
    expect(dropped.styles.display).toBe('')
  })

  it('leaves danmaku that are not moving yet alone', () => {
    clock = 10_000
    const waiting = new FakeDanmaku(0)
    waiting.moving = false
    const { scrub } = setup([waiting])

    scrub.begin(60, 0)
    scrub.update(60, 1)
    expect(waiting.styles).toEqual({})
  })
})
