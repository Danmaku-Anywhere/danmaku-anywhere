import { DanmakuRenderer } from '@danmaku-anywhere/danmaku-engine'
import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { createElement } from 'react'
import ReactDOM from 'react-dom/client'
import { uiContainer } from '@/common/ioc/uiIoc'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { ModelEntry } from '@/common/models/schema'
import type {
  DanmakuOptions,
  OcclusionModel,
  OcclusionQuality,
} from '@/common/options/danmakuOptions/constant'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import type { SegmentationStats } from '@/common/rpcClient/background/types'
import { injectCss } from '@/content/common/injectCss'
import {
  createDanmakuProbe,
  DanmakuComponent,
} from '@/content/player/components/DanmakuComponent'
import { DanmakuLayoutService } from '@/content/player/danmakuLayout/DanmakuLayoutService'
import { RectObserver } from '@/content/player/danmakuManager/RectObserver'
import { DanmakuDebugOverlayService } from '@/content/player/debugOverlay/DanmakuDebugOverlayService'
import { OcclusionService } from '@/content/player/occlusion/OcclusionService'
import type { OcclusionStatus } from '@/content/player/occlusion/types'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'
import { recordRenderedComment } from './devRenderLog'

const OCCLUSION_QUALITY_PRESETS: Record<
  OcclusionQuality,
  { captureSize: number; minIntervalMs: number; outputMaxSide: number }
> = {
  low: { captureSize: 192, minIntervalMs: 120, outputMaxSide: 256 },
  medium: { captureSize: 256, minIntervalMs: 80, outputMaxSide: 320 },
  high: { captureSize: 256, minIntervalMs: 50, outputMaxSide: 384 },
}

@injectable('Singleton')
export class DanmakuManagerService {
  private logger: ILogger

  private readonly renderer = new DanmakuRenderer((node, props) => {
    recordRenderedComment(props.text)
    const root = ReactDOM.createRoot(node)
    root.render(createElement(DanmakuComponent, props))
    return () => root.unmount()
  }, createDanmakuProbe)
  private readonly nodes: {
    wrapper: HTMLElement
    container: HTMLElement
  }

  private parent?: HTMLElement

  public video: HTMLVideoElement | null = null
  private comments: CommentEntity[] = []
  private hasComments = false

  public isMounted = false

  private rect = new DOMRectReadOnly()
  private injectedCss: HTMLElement[] = []

  private rectObs?: RectObserver

  private offsetMs = 0

  private occlusion = false
  private occlusionConfidence = 0.5
  private occlusionEdgeSoftness = 4
  private occlusionQuality: OcclusionQuality = 'medium'
  private occlusionModel: OcclusionModel = 'people'
  private occlusionStatusListener?: (status: OcclusionStatus) => void
  private occlusionRunningListener?: (running: boolean) => void
  private occlusionActiveListener?: () => void
  private occlusionDisengagedListener?: () => void
  private occlusionEngaged = false
  private debug = false

  constructor(
    @inject(VideoNodeObserverService)
    private videoNodeObs: VideoNodeObserverService,
    @inject(DanmakuLayoutService)
    layoutManager: DanmakuLayoutService,
    @inject(DanmakuDebugOverlayService)
    private debugOverlayService: DanmakuDebugOverlayService,
    @inject(OcclusionService)
    private occlusionService: OcclusionService,
    @inject(EpisodeClock) private episodeClock: EpisodeClock,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[DanmakuManagerService]')

    this.nodes = {
      wrapper: layoutManager.wrapper,
      container: layoutManager.container,
    }

    this.debugOverlayService.attach(this.renderer)
    this.episodeClock.onChange(() => this.applyOffset())

    const extensionOptionsService = uiContainer.get(ExtensionOptionsService)

    extensionOptionsService
      .get()
      .then((options) => {
        this.debug = options.debug
        this.debugOverlayService.setDebugEnabled(options.debug)
        this.occlusionService.setDebug(options.debug)
      })
      .catch((e) => this.logger.error(e))
    extensionOptionsService.onChange((options) => {
      this.debug = options.debug
      this.debugOverlayService.setDebugEnabled(options.debug)
      this.occlusionService.setDebug(options.debug)
    })
  }

  start(videoSelector: string) {
    this.logger.debug('Starting')

    this.videoNodeObs.addEventListener(
      'videoNodeChange',
      this.handleVideoNodeChange.bind(this)
    )
    this.videoNodeObs.addEventListener(
      'videoNodeRemove',
      this.handleVideoNodeRemove.bind(this)
    )

    this.videoNodeObs.start(videoSelector).catch((e) => {
      this.logger.error(e)
    })
  }

  public getWrapper() {
    return this.nodes.wrapper
  }

  private setupObs(video: HTMLVideoElement) {
    this.rectObs = new RectObserver(video)

    this.rectObs.onRectChange(this.handleRectChange)
  }

  private teardownObs() {
    this.rectObs?.cleanup()
    this.rectObs = undefined
  }

  private handleVideoNodeChange = (video: HTMLVideoElement) => {
    this.video = video

    this.teardownObs()
    this.setupObs(video)
    this.nodes.wrapper.style.visibility = 'visible'

    if (this.hasComments) {
      this.createDanmaku()
      this.debugOverlayService.mount()
    }
  }

  private handleVideoNodeRemove = (prev: HTMLVideoElement) => {
    this.video = null
    this.teardownObs()
    this.stopRendering()
    this.nodes.wrapper.style.visibility = 'hidden'
  }

  private handleRectChange = (rect: DOMRectReadOnly, notify = true) => {
    this.rect = rect
    this.updateContainerStyles()
    this.renderer.resize()
  }

  private updateContainerStyles() {
    this.nodes.wrapper.style.top = `${this.rect.top}px`
    this.nodes.wrapper.style.left = `${this.rect.left}px`
    this.nodes.wrapper.style.width = `${this.rect.width}px`
    this.nodes.wrapper.style.height = `${this.rect.height}px`
  }

  private createDanmaku() {
    if (!this.video || !this.hasComments) {
      return
    }

    if (!this.isMounted) {
      this.logger.debug('Mounting danmaku')

      this.attachContainer()

      this.renderer.create(this.nodes.container, this.video, this.comments)
      this.isMounted = true
    } else {
      // recreate to fix danmaku getting "stuck" on screen
      if (this.renderer.created) {
        this.renderer.destroy()
      }

      this.renderer.create(this.nodes.container, this.video, this.comments)
    }
    this.updateOcclusion()
  }

  mount(comments: CommentEntity[]) {
    this.comments = comments
    this.hasComments = true
    if (this.video) {
      this.logger.debug('Mounting danmaku')
      this.createDanmaku()
      this.debugOverlayService.mount()
    } else {
      this.logger.debug('Video is not ready, waiting for video to be ready')
    }
  }

  unmount() {
    this.stopRendering()
    this.comments = []
    this.hasComments = false
  }

  // Keeps the comments: the controller says when they are to go, and until
  // then they show again on the page's next video.
  private stopRendering() {
    if (!this.isMounted) {
      return
    }

    this.cleanupInjectedCss()
    this.logger.debug('Unmounting danmaku')
    this.debugOverlayService.unmount()
    this.removeContainer()
    this.renderer.destroy()
    this.isMounted = false
    this.updateOcclusion()
  }

  setParent(parent: HTMLElement) {
    this.parent = parent
    this.parent.appendChild(this.nodes.wrapper)
  }

  updateConfig(config: Partial<DanmakuOptions>) {
    this.cleanupInjectedCss()
    if (config.occlusion !== undefined) {
      this.occlusion = config.occlusion
    }
    if (config.occlusionConfidence !== undefined) {
      this.occlusionConfidence = config.occlusionConfidence
    }
    if (config.occlusionEdgeSoftness !== undefined) {
      this.occlusionEdgeSoftness = config.occlusionEdgeSoftness
    }
    if (config.occlusionQuality !== undefined) {
      this.occlusionQuality = config.occlusionQuality
    }
    if (config.occlusionModel !== undefined) {
      this.occlusionModel = config.occlusionModel
    }
    if (this.parent && config.useCustomCss === true && config.customCss) {
      // TODO: validate css
      this.injectedCss = injectCss(this.parent, [config.customCss])
    }
    if (config.offset !== undefined) {
      this.offsetMs = config.offset
    }
    this.renderer.updateConfig({ ...config, offset: this.renderOffset() })
    this.updateContainerStyles()
    this.updateOcclusion()
  }

  setOffset(offset: number) {
    this.offsetMs = offset
    this.applyOffset()
  }

  private applyOffset() {
    this.renderer.setOffset(this.renderOffset())
  }

  private renderOffset() {
    if (this.episodeClock.isSegmented) {
      return -this.episodeClock.startSec * 1000
    }
    return this.offsetMs
  }

  /** Seeks to `episodeSec`, unless it falls in an earlier segment. */
  seek(episodeSec: number) {
    const time = this.episodeClock.toVideoTime(episodeSec)
    if (this.video && time >= 0) {
      this.video.currentTime = time
    }
  }

  private removeContainer() {
    this.nodes.container.remove()
  }

  private attachContainer() {
    if (this.nodes.container.isConnected) {
      return
    }
    this.nodes.wrapper.appendChild(this.nodes.container)
  }

  show() {
    this.renderer.show()
  }

  hide() {
    this.renderer.hide()
  }

  setOcclusionMaskUrl(url?: string) {
    this.renderer.setOcclusionMaskUrl(url)
  }

  getSegmentationStats(): SegmentationStats {
    const stats = this.occlusionService.getStats()
    return {
      ...stats,
      model: stats.running ? this.occlusionModel : null,
    }
  }

  setOcclusionDebugOverlay(enabled: boolean) {
    this.occlusionService.setDebug(enabled)
  }

  onOcclusionStatus(listener: (status: OcclusionStatus) => void) {
    this.occlusionStatusListener = listener
  }

  onOcclusionRunningChange(listener: (running: boolean) => void) {
    this.occlusionRunningListener = listener
  }

  onOcclusionActive(listener: () => void) {
    this.occlusionActiveListener = listener
  }

  onOcclusionDisengaged(listener: () => void) {
    this.occlusionDisengagedListener = listener
  }

  private updateOcclusion() {
    const shouldRun = this.occlusion && this.isMounted && this.video !== null
    if (!shouldRun) {
      // Notify once per engaged -> disengaged transition so a status surface can
      // drop a stranded error/loading row (stop() alone is invisible when the
      // loop was already stopped).
      if (this.occlusionEngaged) {
        this.occlusionEngaged = false
        this.occlusionDisengagedListener?.()
      }
      this.occlusionService.reset()
      return
    }
    this.occlusionEngaged = true
    void this.configureOcclusion()
  }

  private async configureOcclusion() {
    const modelId = this.occlusionModel
    let descriptor: ModelEntry
    try {
      descriptor = (
        await chromeRpcClient.occlusionResolveModel({ id: modelId })
      ).data
    } catch (e) {
      // Resolution failed (transient background RPC error); stop rather than
      // leave a stale model running while the UI shows a different one.
      this.logger.error(e)
      this.occlusionService.reset()
      return
    }
    // A newer update may have superseded this resolve while it was in flight
    // (model toggled, video removed, occlusion disabled); skip the stale config.
    if (
      this.occlusionModel !== modelId ||
      !this.occlusion ||
      !this.isMounted ||
      !this.video
    ) {
      return
    }
    // Per-model capture tuning comes from the descriptor; the quality preset
    // supplies the baseline and always governs the output resolution.
    const preset = OCCLUSION_QUALITY_PRESETS[this.occlusionQuality]
    const capture = descriptor.capture
    this.occlusionService.configure({
      descriptor,
      captureSize: capture?.size ?? preset.captureSize,
      capturePreserveAspect: capture?.preserveAspect ?? false,
      minIntervalMs: capture?.minIntervalMs ?? preset.minIntervalMs,
      outputMaxSide: preset.outputMaxSide,
      threshold: this.occlusionConfidence,
      edgeSoftness: this.occlusionEdgeSoftness,
      debug: this.debug,
      applyMask: (url) => this.setOcclusionMaskUrl(url),
      onStatus: (status) => this.occlusionStatusListener?.(status),
      onRunningChange: (running) => this.occlusionRunningListener?.(running),
      onActive: () => this.occlusionActiveListener?.(),
    })
    this.occlusionService.start(this.video)
  }

  resize() {
    this.handleRectChange(this.rect, false)
  }

  private cleanupInjectedCss() {
    this.injectedCss.forEach((style) => style.remove())
    this.injectedCss = []
  }
}
