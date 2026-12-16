import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCappedFrames } from './cappedFrames'

let frameCallbacks = new Map<number, FrameRequestCallback>()
let nextFrame = 0

function screenAt(hz: number, seconds: number) {
  const frameMs = 1000 / hz
  for (let i = 1; i <= hz * seconds; i++) {
    const due = [...frameCallbacks]
    frameCallbacks = new Map()
    for (const [, callback] of due) {
      callback(i * frameMs)
    }
  }
}

function runLoop(frames: ReturnType<typeof createCappedFrames>) {
  let ticks = 0
  const tick = () => {
    ticks++
    frames.request(tick)
  }
  frames.request(tick)
  return () => ticks
}

vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
  frameCallbacks.set(++nextFrame, callback)
  return nextFrame
})
vi.stubGlobal('cancelAnimationFrame', (id: number) => {
  frameCallbacks.delete(id)
})

afterEach(() => {
  frameCallbacks = new Map()
})

describe('createCappedFrames', () => {
  it.each([
    [60, 60],
    [120, 60],
    [144, 60],
    [30, 30],
  ])('runs a %i Hz screen at %i frames a second', (hz, expected) => {
    const ticks = runLoop(createCappedFrames(60))
    screenAt(hz, 2)
    expect(Math.abs(ticks() / 2 - expected)).toBeLessThanOrEqual(1)
  })

  it('never runs a cancelled frame', () => {
    const frames = createCappedFrames(60)
    let ran = false
    const id = frames.request(() => {
      ran = true
    })
    frames.cancel(id)
    screenAt(120, 1)
    expect(ran).toBe(false)
  })
})
