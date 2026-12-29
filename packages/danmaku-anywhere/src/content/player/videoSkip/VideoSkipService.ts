import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { getTrackingService } from '@/common/telemetry/getTrackingService'
import { SkipButton } from '@/content/player/components/SkipButton/SkipButton'
import { DanmakuLayoutService } from '@/content/player/danmakuLayout/DanmakuLayoutService'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { SkipTarget } from '@/content/player/videoSkip/SkipTarget'
import { VideoEventService } from '../videoEvent/VideoEventService'
import { parseCommentsForJumpTargets } from './videoSkipParser'

interface ActiveButtonEntry {
  node: HTMLElement
  root: Root
  target: SkipTarget
}

@injectable('Singleton')
export class VideoSkipService {
  private logger: ILogger

  private jumpTargets: SkipTarget[] = []
  private activeButton: ActiveButtonEntry | null = null
  private currentVideo: HTMLVideoElement | null = null

  private lastChecked = 0

  private readonly boundHandleTimeUpdate: (event: Event) => void
  private readonly boundHandleSeek: () => void

  constructor(
    @inject(VideoEventService)
    private videoEventService: VideoEventService,
    @inject(DanmakuLayoutService)
    private layoutManager: DanmakuLayoutService,
    @inject(EpisodeClock) private episodeClock: EpisodeClock,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[VideoSkipService]')
    this.boundHandleTimeUpdate = this.handleTimeUpdate.bind(this)
    this.boundHandleSeek = this.handleSeek.bind(this)
    this.episodeClock.onChange(() => this.updateSkipButton())
    this.episodeClock.onOffsetChange(() => this.updateSkipButton())
  }

  enable() {
    this.logger.debug('Enabling')
    this.setupEventListeners()
  }

  disable() {
    this.logger.debug('Disabling')
    this.cleanup()
  }

  setComments(comments: CommentEntity[]) {
    this.removeSkipButton()
    this.jumpTargets = parseCommentsForJumpTargets(comments)
    this.logger.debug(
      `Parsed ${this.jumpTargets.length} jump targets from ${comments.length} comments`,
      this.jumpTargets
    )
  }

  clear() {
    this.jumpTargets = []
    this.removeSkipButton()
    this.currentVideo = null
  }

  debugShowSkipButton() {
    this.logger.debug('Showing debug skip button')
    const time = this.episodeClock.toEpisodeTime(
      this.currentVideo?.currentTime ?? 120
    )
    const target = new SkipTarget({
      startTime: time,
      endTime: time + 90,
    })
    this.showSkipButton(target)
  }

  private setupEventListeners() {
    this.videoEventService.addVideoEventListener(
      'timeupdate',
      this.boundHandleTimeUpdate
    )
    this.videoEventService.addVideoEventListener('seeked', this.boundHandleSeek)
  }

  private removeEventListeners() {
    this.videoEventService.removeVideoEventListener(
      'timeupdate',
      this.boundHandleTimeUpdate
    )
    this.videoEventService.removeVideoEventListener(
      'seeked',
      this.boundHandleSeek
    )
  }

  private handleTimeUpdate(event: Event) {
    const now = Date.now()

    // throttle check to every 2s
    if (now - this.lastChecked < 2000) {
      return
    }

    this.lastChecked = now

    const video = event.target as HTMLVideoElement
    this.currentVideo = video
    const currentTime = this.episodeClock.toEpisodeTime(video.currentTime)

    if (this.activeButton && !this.activeButton.target.isInRange(currentTime)) {
      this.removeSkipButton()
    }

    const nextTarget = this.jumpTargets.find(
      (target) =>
        !target.isShown() && !target.isClosed() && target.isInRange(currentTime)
    )
    if (nextTarget) {
      this.showSkipButton(nextTarget)
    }
  }

  private handleSeek() {
    // reset shown status after seeking
    this.removeSkipButton()
    this.jumpTargets.forEach((target: SkipTarget) => {
      target.hide()
    })
  }

  private showSkipButton(target: SkipTarget) {
    if (!this.layoutManager.wrapper) {
      return
    }

    this.logger.debug('Creating skip buttons', target)
    this.removeSkipButton()

    const mountNode = document.createElement('div')
    this.layoutManager.uiLayer.appendChild(mountNode)

    this.activeButton = { node: mountNode, root: createRoot(mountNode), target }
    this.renderSkipButton()
    target.show()
  }

  private updateSkipButton() {
    if (!this.activeButton || !this.currentVideo) {
      return
    }
    const { target } = this.activeButton
    const time = this.episodeClock.toEpisodeTime(this.currentVideo.currentTime)
    if (target.isInRange(time)) {
      this.renderSkipButton()
      return
    }
    this.removeSkipButton()
    target.hide()
  }

  private renderSkipButton() {
    if (!this.activeButton) {
      return
    }
    const { root, target } = this.activeButton
    root.render(
      createElement(SkipButton, {
        skipToSec: this.episodeClock.toVideoTime(target.endTime),
        onClick: () => {
          getTrackingService().track('clickSkipButton', { target })
          this.jumpToTime(target.endTime)
          this.removeSkipButton()
        },
        onClose: () => {
          target.close()
          this.removeSkipButton()
        },
      })
    )
  }

  private jumpToTime(targetTime: number) {
    if (this.currentVideo) {
      this.logger.debug(`Jumping to time: ${targetTime}s`)
      this.currentVideo.currentTime = this.episodeClock.toVideoTime(targetTime)
    }
  }

  private removeSkipButton() {
    const entry = this.activeButton
    if (!entry) {
      return
    }
    this.logger.debug('Removing active button', entry)
    entry.root.unmount()
    entry.node.remove()
    this.activeButton = null
  }

  private cleanup() {
    this.removeEventListeners()
    this.removeSkipButton()
  }
}
