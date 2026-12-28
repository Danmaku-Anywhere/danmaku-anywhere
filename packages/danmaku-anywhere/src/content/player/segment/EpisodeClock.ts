import { injectable } from 'inversify'
import type { PlayerSegment } from '@/common/rpcClient/background/types'

/**
 * Converts between the video's own time and the episode's, which danmaku are
 * timed against. They differ by the user's time offset or, for a site that
 * plays an episode as several videos, by where the segment starts. Segment
 * mode ignores the offset.
 */
@injectable('Singleton')
export class EpisodeClock {
  private segment: PlayerSegment | null = null
  private offsetMs = 0
  private listeners = new Set<() => void>()
  private offsetListeners = new Set<() => void>()

  get isSegmented() {
    return this.segment !== null
  }

  /** When in the episode the video starts. */
  get startSec() {
    return this.segment?.startSec ?? 0
  }

  /** How much of the video before it each video repeats. */
  get overlapSec() {
    return this.segment?.overlapSec ?? 0
  }

  /** How much later than their own time danmaku play in the video. */
  get danmakuDelayMs() {
    return this.segment ? -this.segment.startSec * 1000 : this.offsetMs
  }

  toEpisodeTime(videoSec: number) {
    return videoSec - this.danmakuDelayMs / 1000
  }

  toVideoTime(episodeSec: number) {
    return episodeSec + this.danmakuDelayMs / 1000
  }

  /** Where to seek the video, or null when the time is in an earlier segment. */
  toSeekTime(episodeSec: number) {
    const time = this.toVideoTime(episodeSec)
    if (time >= 0) {
      return time
    }
    return this.segment ? null : 0
  }

  setOffset(offsetMs: number) {
    if (offsetMs === this.offsetMs) {
      return
    }
    this.offsetMs = offsetMs
    for (const listener of this.offsetListeners) {
      listener()
    }
  }

  /** null leaves segment mode. */
  setSegment(segment: PlayerSegment | null) {
    if (
      segment?.startSec === this.segment?.startSec &&
      segment?.overlapSec === this.segment?.overlapSec
    ) {
      return
    }
    this.segment = segment
    for (const listener of this.listeners) {
      listener()
    }
  }

  onChange(listener: () => void) {
    this.listeners.add(listener)
  }

  onOffsetChange(listener: () => void) {
    this.offsetListeners.add(listener)
  }
}
