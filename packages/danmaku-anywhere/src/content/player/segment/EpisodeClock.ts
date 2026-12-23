import { injectable } from 'inversify'
import type { PlayerSegment } from '@/common/rpcClient/background/types'

/**
 * Converts between the video's own time and the episode's, which danmaku are
 * timed against. They differ in segment mode, for a site that plays an
 * episode as several videos.
 */
@injectable('Singleton')
export class EpisodeClock {
  private segment: PlayerSegment | null = null
  private listeners = new Set<() => void>()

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

  toEpisodeTime(videoSec: number) {
    return videoSec + this.startSec
  }

  toVideoTime(episodeSec: number) {
    return episodeSec - this.startSec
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
}
