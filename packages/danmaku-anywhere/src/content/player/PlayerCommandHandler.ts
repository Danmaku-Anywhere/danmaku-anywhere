import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { DanmakuOptionsService } from '@/common/options/danmakuOptions/service'
import { isInfoPanelEnabled } from '@/common/options/extensionOptions/infoPanel'
import type { ExtensionOptions } from '@/common/options/extensionOptions/schema'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { contentPlatform } from '@/common/platform/platform'
import { createRpcServer } from '@/common/rpc/server'
import { playerRpcClient } from '@/common/rpcClient/background/client'
import type {
  ControllerSession,
  PlayerRelayCommands,
  PlayerSegment,
} from '@/common/rpcClient/background/types'
import { storeFinishedVideo } from '@/content/common/finishedVideo'
import { createPopoverRoot } from '@/content/common/host/createPopoverRoot'
import { injectCss } from '@/content/common/injectCss'
import danmakuComponentCss from '@/content/player/components/DanmakuComponent.css?inline'
import skipButtonCss from '@/content/player/components/SkipButton/SkipButton.css?inline'
import { PLAYER_ROOT_ID } from '@/content/player/constants/rootId'
import { DanmakuManagerService } from '@/content/player/danmakuManager/DanmakuManagerService'
import densityPlotCss from '@/content/player/densityPlot/DanmakuDensityChart.css?inline'
import { DanmakuDensityService } from '@/content/player/densityPlot/DanmakuDensityService'
import { PlayerIdleService } from '@/content/player/idle/PlayerIdleService'
import { InfoPanelService } from '@/content/player/infoPanel/InfoPanelService'
import { OcclusionEntryDeriver } from '@/content/player/infoPanel/occlusionEntry'
import infoPanelCss from '@/content/player/infoPanel/PlayerInfoPanel.css?inline'
import { buildSakuraCssVars } from '@/content/player/infoPanel/sakuraCssVars'
import { createPipWindow, moveElement } from '@/content/player/pipUtils'
import { PlayerDanmakuState } from '@/content/player/playerDanmakuState'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { SegmentVideoReporter } from '@/content/player/segment/SegmentVideoReporter'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'
import { VideoNodeObserverService } from '@/content/player/videoObserver/VideoNodeObserverService'
import { VideoSkipService } from '@/content/player/videoSkip/VideoSkipService'
import { reparentPopover } from '../common/reparentPopover'
import { getDeepFullscreenElement } from '../common/shadowDom/deepFullscreenElement'

interface StartContext {
  frameId: number
  query: string
  session: ControllerSession
  sendPlayerReady: () => void
}

@injectable('Singleton')
export class PlayerCommandHandler {
  private logger: ILogger
  private frameId = -1
  private root!: HTMLDivElement
  private enableFullscreenInteraction = true
  private readonly occlusionDeriver = new OcclusionEntryDeriver()
  private sendPlayerReady: () => void = () => {
    // no-op, replace in start()
  }

  constructor(
    @inject(DanmakuManagerService) private manager: DanmakuManagerService,
    @inject(VideoNodeObserverService)
    private videoNodeObs: VideoNodeObserverService,
    @inject(VideoEventService) private videoEvent: VideoEventService,
    @inject(VideoSkipService) private videoSkip: VideoSkipService,
    @inject(DanmakuDensityService) private density: DanmakuDensityService,
    @inject(EpisodeClock) private episodeClock: EpisodeClock,
    @inject(SegmentVideoReporter)
    private segmentReporter: SegmentVideoReporter,
    @inject(PlayerIdleService) private playerIdle: PlayerIdleService,
    @inject(InfoPanelService) private infoPanel: InfoPanelService,
    @inject(DanmakuOptionsService)
    private danmakuOptions: DanmakuOptionsService,
    @inject(ExtensionOptionsService)
    private extensionOptions: ExtensionOptionsService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[PlayerCommandHandler]')
  }

  /**
   * Initialize DOM, wire events, create the full RPC server, and start video detection.
   */
  async start(ctx: StartContext) {
    this.frameId = ctx.frameId
    this.sendPlayerReady = ctx.sendPlayerReady
    this.danmakuState.adopt(ctx.session)

    await this.setupDom()
    this.wireLifecycleEvents()
    this.wireStorageEvents()
    this.wireOcclusionStatus()
    this.wireWindowEvents()
    this.createRpcServer()
    this.requestPanelState()

    this.playerIdle.start()
    this.manager.start(ctx.query)
  }

  /**
   * Pull the current pipeline entry now that the full server is listening, in
   * case the controller's push raced or dropped during the handshake.
   */
  private requestPanelState() {
    void playerRpcClient.controller['relay:event:requestPanelState'](
      { frameId: this.frameId },
      { optional: true, silent: true }
    )
  }

  private async setupDom() {
    const { root, shadowRoot } = await createPopoverRoot({ id: PLAYER_ROOT_ID })
    this.root = root

    this.manager.setParent(shadowRoot)
    injectCss(shadowRoot, [
      buildSakuraCssVars(),
      skipButtonCss,
      densityPlotCss,
      danmakuComponentCss,
      infoPanelCss,
    ])
    this.infoPanel.mount()
  }

  private wireLifecycleEvents() {
    this.videoNodeObs.addEventListener('videoNodeChange', (video) => {
      playerRpcClient.controller['relay:event:videoChange']({
        frameId: this.frameId,
        data: {
          src: video.src || video.currentSrc,
          width: video.clientWidth,
          height: video.clientHeight,
          playing: !video.paused,
          muted: video.muted,
        },
      })
    })

    this.videoNodeObs.addEventListener('videoNodeRemove', () => {
      playerRpcClient.controller['relay:event:videoRemoved']({
        frameId: this.frameId,
      })
    })

    for (const event of ['play', 'pause', 'volumechange'] as const) {
      this.videoEvent.addVideoEventListener(event, () => {
        const video = this.videoEvent.getVideoElement()
        if (video) {
          this.sendVideoState(video)
        }
      })
    }

    this.videoEvent.onTimeEvent(0.5, () => {
      playerRpcClient.controller['relay:event:preloadNextEpisode']({
        frameId: this.frameId,
      })
    })
  }

  private sendVideoState(video: HTMLVideoElement) {
    void playerRpcClient.controller['relay:event:videoStateChange']({
      frameId: this.frameId,
      data: {
        playing: !video.paused,
        muted: video.muted,
      },
    })
  }

  private wireStorageEvents() {
    this.danmakuOptions.onChange((options) => {
      this.manager.updateConfig(options)
      this.density.setOffset(options.offset)
    })
    this.danmakuOptions.get().then((options) => {
      this.manager.updateConfig(options)
      this.density.setOffset(options.offset)
    })
    this.density.setOffsetHandlers({
      preview: (offset) => {
        this.manager.setOffset(offset)
      },
      commit: (offset) => {
        void this.danmakuOptions.update({ offset })
      },
      previewSegmentStart: (startSec) => this.moveSegment(startSec),
      commitSegmentStart: (startSec) => {
        this.moveSegment(startSec)
        void playerRpcClient.controller['relay:event:segmentEdited']({
          frameId: this.frameId,
          data: startSec,
        })
      },
      stepSegmentOverlap: (stepSec) => {
        void playerRpcClient.controller['relay:event:segmentOverlapStep']({
          frameId: this.frameId,
          data: stepSec,
        })
      },
      hideChip: () => {
        void this.extensionOptions.get().then((options) =>
          this.extensionOptions.update({
            playerOptions: { ...options.playerOptions, showOffsetChip: false },
          })
        )
      },
    })

    this.extensionOptions.get().then((options) => {
      this.applyExtensionOptions(options)
    })
    this.extensionOptions.onChange((options) => {
      this.applyExtensionOptions(options)
    })
  }

  private applyExtensionOptions(
    options: Pick<ExtensionOptions, 'playerOptions' | 'infoPanel'>
  ) {
    this.infoPanel.setEnabled(isInfoPanelEnabled(options.infoPanel))
    if (options.playerOptions.showSkipButton) {
      this.videoSkip.enable()
    } else {
      this.videoSkip.disable()
    }
    if (options.playerOptions.showDanmakuTimeline) {
      this.density.enable()
    } else {
      this.density.disable()
    }
    this.density.setChipEnabled(options.playerOptions.showOffsetChip)
    this.enableFullscreenInteraction =
      options.playerOptions.enableFullscreenInteraction
  }

  private wireOcclusionStatus() {
    this.manager.onOcclusionStatus((status) => {
      void playerRpcClient.controller['relay:event:occlusionStatus'](
        {
          frameId: this.frameId,
          data: status,
        },
        { optional: true }
      )
      this.applyOcclusion(() => this.occlusionDeriver.setStatus(status))
    })
    this.manager.onOcclusionRunningChange((running) => {
      this.applyOcclusion(() => this.occlusionDeriver.setRunning(running))
    })
    this.manager.onOcclusionActive(() => {
      this.applyOcclusion(() => this.occlusionDeriver.setActive())
    })
    this.manager.onOcclusionDisengaged(() => {
      this.applyOcclusion(() => this.occlusionDeriver.reset())
    })
  }

  private applyOcclusion(mutate: () => void) {
    mutate()
    this.infoPanel.setOcclusionEntry(this.occlusionDeriver.current())
  }

  private wireWindowEvents() {
    document.addEventListener('fullscreenchange', () => {
      if (this.enableFullscreenInteraction) {
        reparentPopover(this.root, document, getDeepFullscreenElement(document))
      } else {
        reparentPopover(this.root, document, null)
      }
      void playerRpcClient.controller['relay:event:showPopover']({
        frameId: this.frameId,
      })
    })

    this.wireInteractionProxy()
  }

  /**
   * Forward user interaction events to the controller so the FAB
   * shows/hides correctly when the user interacts inside an iframe.
   * Only active for iframe frames (frameId > 0) since the main frame
   * already has direct event listeners on its own window.
   */
  private wireInteractionProxy() {
    if (this.frameId === 0) {
      return
    }

    let lastSent = 0
    const THROTTLE_MS = 1000

    const sendInteraction = () => {
      const now = Date.now()
      if (now - lastSent < THROTTLE_MS) {
        return
      }
      lastSent = now
      void playerRpcClient.controller['relay:event:userInteraction'](
        { frameId: this.frameId },
        { silent: true, optional: true }
      )
    }

    document.addEventListener('mousemove', sendInteraction, { capture: true })
    document.addEventListener('click', sendInteraction, { capture: true })
    document.addEventListener('touchmove', sendInteraction, {
      capture: true,
      passive: true,
    })
  }

  /**
   * Full RPC server, replaces the lite server after handshake
   */
  private createRpcServer() {
    const server = createRpcServer<PlayerRelayCommands>(
      {
        'relay:command:start': async ({ data: { query, session } }) => {
          if (this.danmakuState.adopt(session)) {
            this.manager.start(query)
          }
        },
        'relay:command:apply': async ({ data }) => {
          this.danmakuState.apply(data)
        },
        'relay:command:seek': async ({ data: time }) => {
          this.manager.seek(time)
        },
        'relay:command:previewOffset': async ({ data: offset }) => {
          this.manager.setOffset(offset)
          this.density.setOffset(offset)
        },
        'relay:command:controllerReady': async ({ data: { session } }) => {
          if (!this.danmakuState.adopt(session)) {
            return
          }
          this.logger.debug('Controller ready, re-sending playerReady')
          this.sendPlayerReady()
        },
        'relay:command:enterPip': async () => {
          await this.enterPip()
        },
        'relay:command:debugSkipButton': async () => {
          this.videoSkip.debugShowSkipButton()
        },
        'relay:command:getSegmentationStats': async () => {
          return this.manager.getSegmentationStats()
        },
        'relay:command:setOcclusionDebugOverlay': async ({ data: enabled }) => {
          this.manager.setOcclusionDebugOverlay(enabled)
        },
        'relay:command:syncPanelState': async ({ data: entry }) => {
          this.infoPanel.setPipelineEntry(entry)
        },
      },
      {
        logger: this.logger,
        context: { frameId: this.frameId },
        filter: (method, data) => {
          if (method === 'relay:command:controllerReady') {
            return true
          }
          if (import.meta.env.DEV) {
            if (data.frameId === undefined) {
              throw new Error('frameId is required')
            }
          }
          if (data.frameId !== this.frameId) {
            return false
          }
          return true
        },
      }
    )

    server.listen(contentPlatform.runtime.onMessage)
  }

  private readonly danmakuState = new PlayerDanmakuState({
    mount: (comments) => {
      this.mount(comments)
    },
    unmount: () => {
      this.unmount()
    },
    setVisible: (visible) => {
      if (visible) {
        this.manager.show()
      } else {
        this.manager.hide()
      }
    },
    setSegment: (segment) => {
      this.setSegment(segment)
    },
  })

  private mount(comments: CommentEntity[]) {
    this.manager.mount(comments)
    this.videoSkip.setComments(comments)
    this.density.setComments(comments)
  }

  private moveSegment(startSec: number | null) {
    if (startSec === null) {
      this.setSegment(null)
      return
    }
    this.setSegment({ startSec, overlapSec: this.episodeClock.overlapSec })
  }

  private setSegment(segment: PlayerSegment | null) {
    this.episodeClock.setSegment(segment)
    if (segment === null) {
      this.segmentReporter.stop()
      return
    }
    this.segmentReporter.start({
      loaded: (durationSec) => {
        this.storeFinished(null)
        void playerRpcClient.controller['relay:event:segmentVideoLoaded']({
          frameId: this.frameId,
          data: durationSec,
        })
      },
      finished: (durationSec) => {
        this.storeFinished(durationSec)
        void playerRpcClient.controller['relay:event:segmentVideoFinished']({
          frameId: this.frameId,
          data: durationSec,
        })
      },
    })
  }

  private storeFinished(durationSec: number | null) {
    const isTopFrame = this.frameId === 0
    if (isTopFrame && (durationSec === null || this.manager.isMounted)) {
      storeFinishedVideo(durationSec)
    }
  }

  private unmount() {
    this.manager.unmount()
    this.videoSkip.clear()
    this.density.clear()
  }

  private async enterPip() {
    const pipWindow = await createPipWindow()

    const pipContainer = pipWindow.document.createElement('div')
    pipContainer.style.setProperty('position', 'absolute', 'important')
    pipContainer.style.setProperty('z-index', '2147483647', 'important')
    pipContainer.style.setProperty('left', '0', 'important')
    pipContainer.style.setProperty('top', '0', 'important')

    pipWindow.document.body.appendChild(pipContainer)

    const delayResize = () => {
      setTimeout(() => {
        this.manager.resize()
      }, 100)
    }

    const restoreWrapper = moveElement(this.manager.getWrapper(), pipContainer)
    const restoreVideo = moveElement(
      this.manager.video!,
      pipWindow.document.body
    )

    // The panel's styles live in the player shadow root, which the PiP window
    // does not inherit. Hide it for the PiP session so it does not render as an
    // unstyled block, and restore it when PiP closes.
    this.infoPanel.setPipActive(true)

    delayResize()

    pipWindow.addEventListener('pagehide', () => {
      restoreVideo()
      restoreWrapper()
      this.infoPanel.setPipActive(false)
      delayResize()
    })
  }
}
