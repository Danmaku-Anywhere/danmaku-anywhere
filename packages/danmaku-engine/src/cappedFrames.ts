import type { FrameScheduler } from '@mr-quin/danmu'

// Frames on a 60 Hz screen arrive a little early or late; without this
// margin about half of them would be skipped.
const JITTER_MS = 1

/**
 * Animation frames at no more than `maxPerSecond`, for screens that refresh
 * faster. On a 120 Hz screen every other frame runs; on 144 Hz the skipped
 * frames vary so the average stays at the cap.
 */
export function createCappedFrames(maxPerSecond: number): FrameScheduler {
  const interval = 1000 / maxPerSecond
  const pending = new Map<number, number>()
  let nextId = 0
  let last = Number.NEGATIVE_INFINITY

  return {
    request(callback) {
      const id = ++nextId
      const step = (now: number) => {
        const elapsed = now - last
        if (elapsed < interval - JITTER_MS) {
          pending.set(id, requestAnimationFrame(step))
          return
        }
        last = now
        if (elapsed > interval && elapsed < 2 * interval) {
          last -= elapsed - interval
        }
        pending.delete(id)
        callback()
      }
      pending.set(id, requestAnimationFrame(step))
      return id
    },
    cancel(id) {
      const frame = pending.get(id)
      if (frame !== undefined) {
        cancelAnimationFrame(frame)
        pending.delete(id)
      }
    },
    now: () => performance.now(),
  }
}
