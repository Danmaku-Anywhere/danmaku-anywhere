import { injectable } from 'inversify'

/**
 * Converts between the video's own time and the episode's, which danmaku are
 * timed against. They differ in segment mode, for a site that plays an
 * episode as several videos.
 */
@injectable('Singleton')
export class EpisodeClock {
  private segmentStartSec: number | null = null
  private listeners = new Set<() => void>()

  get isSegmented() {
    return this.segmentStartSec !== null
  }

  /** When in the episode the video starts. */
  get startSec() {
    return this.segmentStartSec ?? 0
  }

  toEpisodeTime(videoSec: number) {
    return videoSec + this.startSec
  }

  toVideoTime(episodeSec: number) {
    return episodeSec - this.startSec
  }

  /** null leaves segment mode. */
  setSegmentStart(startSec: number | null) {
    if (startSec === this.segmentStartSec) {
      return
    }
    this.segmentStartSec = startSec
    for (const listener of this.listeners) {
      listener()
    }
  }

  onChange(listener: () => void) {
    this.listeners.add(listener)
  }
}
