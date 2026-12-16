import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyOffset,
  OffsetGesture,
  OffsetScrub,
  offsetScrubRate,
} from '@/content/player/densityPlot/OffsetGesture'

function target(offset = 0) {
  const state = {
    offset,
    previews: [] as number[],
    commits: [] as number[],
  }
  return {
    state,
    target: {
      getOffset: () => state.offset,
      preview: (offsetMs: number) => {
        state.offset = offsetMs
        state.previews.push(offsetMs)
      },
      commit: (offsetMs: number) => {
        state.commits.push(offsetMs)
      },
    },
  }
}

const TIMELINE = () => ({ width: 600, duration: 20 })

function dragged(
  startOffset: number,
  dx: number,
  width: number,
  duration: number
) {
  const { state, target: host } = target(startOffset)
  const gesture = new OffsetScrub(host, 0, () => ({ width, duration }))
  gesture.move(dx, 'normal')
  gesture.finish()
  return state.offset
}

describe('OffsetScrub', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
      setTimeout(callback, 16)
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('previews the latest move once and commits it when finished', () => {
    const { state, target: host } = target()
    const gesture = new OffsetScrub(host, 100, TIMELINE)
    gesture.move(130, 'normal')
    gesture.move(160, 'normal')
    gesture.finish()
    expect(state.previews).toEqual([2000])
    expect(state.commits).toEqual([2000])
  })

  it('commits nothing when it ends where it started', () => {
    const { state, target: host } = target(500)
    const gesture = new OffsetScrub(host, 100, TIMELINE)
    gesture.move(160, 'normal')
    gesture.move(100, 'normal')
    gesture.finish()
    expect(state.commits).toEqual([])
  })

  it('puts the offset back without saving when cancelled', () => {
    const { state, target: host } = target(500)
    const gesture = new OffsetScrub(host, 100, TIMELINE)
    gesture.move(160, 'normal')
    gesture.finish()
    const second = new OffsetScrub(host, 100, TIMELINE)
    second.move(130, 'normal')
    second.cancel()
    expect(state.offset).toBe(2500)
    expect(state.commits).toEqual([2500])
  })

  it('maps a drag to the video time it covers', () => {
    expect(dragged(0, 100, 1000, 600)).toBe(60000)
    expect(dragged(2000, -50, 1000, 600)).toBe(-28000)
  })

  it('snaps to 10 ms steps', () => {
    expect(dragged(0, 1, 1000, 1.234)).toBe(0)
    expect(dragged(0, 10, 1000, 1.234)).toBe(10)
  })

  it('reaches offsets of several minutes', () => {
    expect(dragged(0, 1000, 1000, 1000)).toBe(1000000)
    expect(dragged(0, -1000, 1000, 1000)).toBe(-1000000)
  })

  it('keeps the offset when the timeline has no size or the video no duration', () => {
    expect(dragged(500, 100, 0, 600)).toBe(500)
    expect(dragged(500, 100, 1000, Number.NaN)).toBe(500)
  })

  it('moves at the style page rate while fine', () => {
    const { state, target: host } = target()
    const gesture = new OffsetScrub(host, 0, () => ({
      width: 1000,
      duration: 600,
    }))
    gesture.move(20, 'fine')
    gesture.finish()
    expect(state.offset).toBe(100)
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

describe('OffsetGesture', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
      setTimeout(callback, 16)
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('saves a run of changes once, at the last value', () => {
    const { state, target: host } = target(0)
    const gesture = new OffsetGesture(host)
    gesture.set(100)
    gesture.set(200)
    gesture.finish()
    expect(state.previews).toEqual([200])
    expect(state.commits).toEqual([200])
  })
})

describe('applyOffset', () => {
  it('shows and saves a new offset, and skips the one already set', () => {
    const { state, target: host } = target(300)
    applyOffset(host, 300)
    applyOffset(host, 0)
    expect(state.previews).toEqual([0])
    expect(state.commits).toEqual([0])
  })
})
