import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  applyOffset,
  OffsetGesture,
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

  it('previews the latest move once and commits it when finished', () => {
    const { state, target: host } = target()
    const gesture = new OffsetGesture(host, 100, TIMELINE)
    gesture.move(130, 'normal')
    gesture.move(160, 'normal')
    gesture.finish()
    expect(state.previews).toEqual([2000])
    expect(state.commits).toEqual([2000])
  })

  it('commits nothing when it ends where it started', () => {
    const { state, target: host } = target(500)
    const gesture = new OffsetGesture(host, 100, TIMELINE)
    gesture.move(160, 'normal')
    gesture.move(100, 'normal')
    gesture.finish()
    expect(state.commits).toEqual([])
  })

  it('puts the offset back without saving when cancelled', () => {
    const { state, target: host } = target(500)
    const gesture = new OffsetGesture(host, 100, TIMELINE)
    gesture.move(160, 'normal')
    gesture.finish()
    const second = new OffsetGesture(host, 100, TIMELINE)
    second.move(130, 'normal')
    second.cancel()
    expect(state.offset).toBe(2500)
    expect(state.commits).toEqual([2500])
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
