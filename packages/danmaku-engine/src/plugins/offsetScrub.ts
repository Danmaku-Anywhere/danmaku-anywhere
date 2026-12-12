import type { Danmaku, Manager } from '@mr-quin/danmu'
import type { ParsedComment } from '../parser'

interface Placed {
  danmaku: Danmaku<ParsedComment>
  startPercent: number
}

/**
 * Moves the danmaku already on screen while the time offset is dragged, so
 * they slide with the pointer instead of being cleared and pushed again.
 *
 * danmu has no API to set a danmaku's progress, so this pauses each one and
 * rewrites the start time its progress is computed from. That keeps
 * `resume()` continuing from the new spot once the drag ends.
 */
export class OffsetScrub {
  private placed: Placed[] = []
  private startVideoTime = 0
  private startOffsetSec = 0

  constructor(private readonly manager: Manager<ParsedComment>) {}

  begin(videoTime: number, offsetSec: number) {
    this.manager.freeze()
    this.startVideoTime = videoTime
    this.startOffsetSec = offsetSec
    this.placed = []
    this.manager.each((danmaku) => {
      if (!danmaku.moving) {
        return
      }
      this.placed.push({ danmaku, startPercent: danmaku._getMovePercent() })
    })
  }

  /** Puts every danmaku where it would be at `videoTime` with `offsetSec`. */
  update(videoTime: number, offsetSec: number) {
    for (const entry of this.placed) {
      const percent = this.percentAt(entry, videoTime, offsetSec)
      place(entry.danmaku, percent)
      setHidden(entry.danmaku, percent < 0 || percent >= 1)
    }
  }

  /**
   * Drops the danmaku that the final offset puts off screen and returns the
   * ones it keeps.
   */
  finish(videoTime: number, offsetSec: number): Danmaku<ParsedComment>[] {
    const kept: Danmaku<ParsedComment>[] = []
    for (const entry of this.placed) {
      const percent = this.percentAt(entry, videoTime, offsetSec)
      setHidden(entry.danmaku, false)
      if (percent < 0 || percent >= 1) {
        void entry.danmaku.destroy()
        continue
      }
      place(entry.danmaku, percent)
      kept.push(entry.danmaku)
    }
    this.placed = []
    return kept
  }

  clear() {
    for (const entry of this.placed) {
      setHidden(entry.danmaku, false)
    }
    this.placed = []
  }

  private percentAt(entry: Placed, videoTime: number, offsetSec: number) {
    const shiftMs =
      (videoTime - this.startVideoTime - (offsetSec - this.startOffsetSec)) *
      1000
    return entry.startPercent + shiftMs / entry.danmaku.actualDuration()
  }
}

function place(danmaku: Danmaku<ParsedComment>, percent: number) {
  danmaku.pause()
  if (!danmaku.paused) {
    return
  }
  const progress = danmaku.type === 'facile' ? danmaku._options.progress : 0
  const base = progress && progress > 0 ? progress : 0
  const { recorder } = danmaku
  recorder.startTime =
    recorder.prevPauseTime -
    recorder.pauseTime -
    (percent - base) * danmaku.actualDuration()

  if (danmaku.type !== 'facile' || danmaku.direction === 'none') {
    return
  }
  const sign = danmaku.direction === 'left' ? 1 : -1
  const distance = Math.min(Math.max(percent, 0), 1) * danmaku._summaryWidth()
  danmaku.setStyle('transform', `translateX(${sign * distance}px)`)
}

function setHidden(danmaku: Danmaku<ParsedComment>, hidden: boolean) {
  danmaku.setStyle('display', hidden ? 'none' : '')
}
