import type { ScrubDrag, ScrubSpeed } from '@/common/scrub/ScrubDrag'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'

/** Where an offset change goes: shown at once with `preview`, kept with `commit`. */
export interface OffsetTarget {
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
}

export function applyOffset(target: OffsetTarget, offsetMs: number) {
  if (offsetMs === target.getOffset()) {
    return
  }
  target.preview(offsetMs)
  target.commit(offsetMs)
}

/**
 * One continuous change of the offset, such as a drag or a swipe across a
 * timeline. Moves are previewed at most once a frame, and the result is
 * committed once, when the gesture finishes having changed the offset.
 */
export class OffsetGesture {
  readonly startOffset: number
  private readonly scrub: ScrubDrag
  private readonly framed: FramedPreview

  constructor(
    private readonly target: OffsetTarget,
    startX: number,
    timeline: () => { width: number; duration: number }
  ) {
    this.startOffset = target.getOffset()
    this.scrub = startOffsetScrub(startX, this.startOffset, timeline)
    this.framed = new FramedPreview(target.getOffset, target.preview)
  }

  move(x: number, speed: ScrubSpeed) {
    this.framed.set(this.scrub.move(x, speed))
  }

  finish() {
    this.framed.flush()
    const offset = this.target.getOffset()
    if (offset !== this.startOffset) {
      this.target.commit(offset)
    }
  }

  /** Puts the offset back where the gesture found it, saving nothing. */
  cancel() {
    this.framed.set(this.startOffset)
    this.framed.flush()
  }
}
