import type { Danmaku } from '@mr-quin/danmu'
import type { ParsedComment } from '../parser'

export type ScrubDanmaku = Pick<
  Danmaku<ParsedComment>,
  | 'moving'
  | 'getProgress'
  | 'setProgress'
  | 'actualDuration'
  | 'pause'
  | 'destroy'
>

export interface ScrubManager {
  freeze(): void
  each(fn: (danmaku: ScrubDanmaku) => void): void
}

interface Placed {
  danmaku: ScrubDanmaku
  startProgress: number
}

/**
 * Moves the danmaku already on screen while the time offset is dragged, so
 * they slide with the pointer instead of being cleared and pushed again.
 */
export class OffsetScrub {
  private placed: Placed[] = []
  private startVideoTime = 0
  private startOffsetSec = 0

  constructor(private readonly manager: ScrubManager) {}

  begin(videoTime: number, offsetSec: number) {
    this.manager.freeze()
    this.startVideoTime = videoTime
    this.startOffsetSec = offsetSec
    this.placed = []
    this.manager.each((danmaku) => {
      if (!danmaku.moving) {
        return
      }
      this.placed.push({ danmaku, startProgress: danmaku.getProgress() })
    })
  }

  /** Puts every danmaku where it would be at `videoTime` with `offsetSec`. */
  update(videoTime: number, offsetSec: number) {
    for (const entry of this.placed) {
      entry.danmaku.setProgress(this.progressAt(entry, videoTime, offsetSec))
    }
  }

  /**
   * Drops the danmaku that the final offset puts outside their run and
   * returns the ones it keeps.
   */
  finish(videoTime: number, offsetSec: number): ScrubDanmaku[] {
    const kept: ScrubDanmaku[] = []
    for (const entry of this.placed) {
      const progress = this.progressAt(entry, videoTime, offsetSec)
      if (progress < 0 || progress >= 1) {
        void entry.danmaku.destroy()
        continue
      }
      entry.danmaku.setProgress(progress)
      kept.push(entry.danmaku)
    }
    this.placed = []
    return kept
  }

  /** Puts every danmaku back where the drag found it. */
  clear() {
    for (const entry of this.placed) {
      entry.danmaku.setProgress(entry.startProgress)
    }
    this.placed = []
  }

  private progressAt(entry: Placed, videoTime: number, offsetSec: number) {
    const shiftMs =
      (videoTime - this.startVideoTime - (offsetSec - this.startOffsetSec)) *
      1000
    return entry.startProgress + shiftMs / entry.danmaku.actualDuration()
  }
}
