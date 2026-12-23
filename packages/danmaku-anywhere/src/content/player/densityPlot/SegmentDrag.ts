import type { ScrubSpeed } from '@/common/scrub/ScrubDrag'

// Below zero for a video that opens with something the danmaku do not cover.
export const EARLIEST_START_SEC = -300

const SLOW_SEC_PER_PX = 0.2
// Pointer speeds, in px per ms, between which the drag goes from slow to fast.
const SLOW_POINTER = 0.12
const FAST_POINTER = 0.72
// How many times over a fast drag across the player covers the episode.
const FAST_REACH = 1.3
const SMOOTHING = 0.4

export interface SegmentTarget {
  getStart: () => number
  preview: (startSec: number) => void
  commit: (startSec: number) => void
}

interface EpisodeBar {
  width: number
  episodeSec: number
}

export function clampSegmentStart(startSec: number, episodeSec: number) {
  const clamped = Math.min(episodeSec, Math.max(EARLIEST_START_SEC, startSec))
  return Math.round(clamped * 10) / 10
}

/**
 * One drag of the time a segment starts at, later to the right. The start can
 * be anywhere in the episode and still has to land within a second, so a
 * quick pointer crosses the episode and a slow one moves in fractions of a
 * second.
 */
export class SegmentDrag {
  private readonly initialSec: number
  private current: number
  private lastX: number
  private lastTime: number
  private pointerSpeed = 0

  constructor(
    private readonly target: SegmentTarget,
    { x, time }: { x: number; time: number },
    private readonly bar: () => EpisodeBar
  ) {
    this.initialSec = target.getStart()
    this.current = this.initialSec
    this.lastX = x
    this.lastTime = time
  }

  move(x: number, speed: ScrubSpeed, time: number) {
    const dx = x - this.lastX
    if (dx === 0) {
      return
    }
    const elapsed = Math.max(1, time - this.lastTime)
    this.lastX = x
    this.lastTime = time
    this.pointerSpeed +=
      (Math.abs(dx) / elapsed - this.pointerSpeed) * SMOOTHING

    const { width, episodeSec } = this.bar()
    const secPerPx =
      speed === 'fine' ? SLOW_SEC_PER_PX : this.secPerPx(width, episodeSec)
    this.current = Math.min(
      episodeSec,
      Math.max(EARLIEST_START_SEC, this.current + dx * secPerPx)
    )
    this.target.preview(clampSegmentStart(this.current, episodeSec))
  }

  finish() {
    const startSec = this.target.getStart()
    if (startSec !== this.initialSec) {
      this.target.commit(startSec)
    }
  }

  private secPerPx(width: number, episodeSec: number) {
    if (width <= 0) {
      return SLOW_SEC_PER_PX
    }
    const fast = Math.max(SLOW_SEC_PER_PX, (episodeSec / width) * FAST_REACH)
    const ratio =
      (this.pointerSpeed - SLOW_POINTER) / (FAST_POINTER - SLOW_POINTER)
    const blend = Math.min(1, Math.max(0, ratio))
    return SLOW_SEC_PER_PX + (fast - SLOW_SEC_PER_PX) * blend
  }
}
