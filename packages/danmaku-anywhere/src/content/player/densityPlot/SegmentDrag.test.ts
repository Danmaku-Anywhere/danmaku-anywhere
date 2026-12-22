import { describe, expect, it } from 'vitest'
import { EARLIEST_START_SEC, SegmentDrag } from './SegmentDrag'

const EPISODE_SEC = 1440
const WIDTH = 900

function setup(startSec = 0) {
  const state = { startSec, commits: [] as number[] }
  const drag = new SegmentDrag(
    {
      getStart: () => state.startSec,
      preview: (next) => {
        state.startSec = next
      },
      commit: (next) => {
        state.commits.push(next)
      },
    },
    { x: 0, time: 0 },
    () => ({ width: WIDTH, episodeSec: EPISODE_SEC })
  )
  let x = 0
  let time = 0
  function pull(px: number, pxPerMs: number) {
    const step = Math.sign(px) * 5
    for (let moved = 0; moved < Math.abs(px); moved += 5) {
      x += step
      time += 5 / pxPerMs
      drag.move(x, 'normal', time)
    }
  }
  return { drag, state, pull }
}

describe('SegmentDrag', () => {
  it('crosses the whole episode in one quick pull to the right', () => {
    const { state, pull } = setup()
    pull(WIDTH, 2)
    expect(state.startSec).toBe(EPISODE_SEC)
  })

  it('moves within a second or two when pulled slowly', () => {
    const { state, pull } = setup(1020)
    pull(-10, 0.05)
    expect(state.startSec).toBe(1018)
  })

  it('goes below zero, but not without end', () => {
    const { state, pull } = setup(0)
    pull(-40, 0.05)
    expect(state.startSec).toBe(-8)
    pull(-WIDTH, 2)
    expect(state.startSec).toBe(EARLIEST_START_SEC)
  })

  it('keeps the start once, when let go, and only if it changed', () => {
    const moved = setup(100)
    moved.pull(10, 0.05)
    expect(moved.state.commits).toEqual([])
    moved.drag.finish()
    expect(moved.state.commits).toEqual([102])

    const still = setup(100)
    still.drag.finish()
    expect(still.state.commits).toEqual([])
  })
})
