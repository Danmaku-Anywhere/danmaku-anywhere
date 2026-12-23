import { inject, injectable } from 'inversify'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'

// Some players load the next video just before the current one ends.
const END_TOLERANCE_SEC = 1

export interface SegmentVideoHandlers {
  loaded: (durationSec: number) => void
  /** `null` when the viewer seeks back after reaching the end. */
  finished: (durationSec: number | null) => void
}

/**
 * Reports the length of each video as it loads and as it plays to its end.
 * The length of a finished video is gone once the page swaps its source, so
 * the end has to be reported while the video is still there.
 */
@injectable('Singleton')
export class SegmentVideoReporter {
  private handlers: SegmentVideoHandlers | null = null
  private isListening = false
  private finishedVideo: HTMLVideoElement | null = null

  constructor(
    @inject(VideoEventService) private readonly videoEvent: VideoEventService,
    @inject(VideoNodeObserverService)
    private readonly videoNodeObs: VideoNodeObserverService
  ) {}

  start(handlers: SegmentVideoHandlers) {
    this.handlers = handlers
    if (this.isListening) {
      return
    }
    this.isListening = true
    this.videoNodeObs.addEventListener('videoNodeChange', (video) =>
      this.reportLoaded(video)
    )
    this.on('loadedmetadata', (video) => this.reportLoaded(video))
    this.on('timeupdate', (video) => this.checkFinished(video))
    this.on('ended', (video) => this.checkFinished(video))
    this.on('seeking', (video) => this.checkRewound(video))
    this.on('emptied', () => {
      this.finishedVideo = null
    })
    const video = this.videoEvent.getVideoElement()
    if (video) {
      this.reportLoaded(video)
    }
  }

  stop() {
    this.handlers = null
    this.finishedVideo = null
  }

  private on(
    event: 'loadedmetadata' | 'timeupdate' | 'ended' | 'seeking' | 'emptied',
    listener: (video: HTMLVideoElement) => void
  ) {
    this.videoEvent.addVideoEventListener(event, (e) =>
      listener(e.target as HTMLVideoElement)
    )
  }

  private reportLoaded(video: HTMLVideoElement) {
    if (video.duration > 0 && Number.isFinite(video.duration)) {
      this.handlers?.loaded(video.duration)
    }
  }

  private isAtEnd(video: HTMLVideoElement) {
    return (
      Number.isFinite(video.duration) &&
      video.duration - video.currentTime <= END_TOLERANCE_SEC
    )
  }

  private checkFinished(video: HTMLVideoElement) {
    if (
      !this.handlers ||
      this.finishedVideo === video ||
      !this.isAtEnd(video)
    ) {
      return
    }
    this.finishedVideo = video
    this.handlers.finished(video.duration)
  }

  private checkRewound(video: HTMLVideoElement) {
    if (this.finishedVideo !== video || this.isAtEnd(video)) {
      return
    }
    this.finishedVideo = null
    this.handlers?.finished(null)
  }
}
