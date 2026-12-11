import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { debounce } from '@mui/material'
import { inject, injectable } from 'inversify'
import { i18n } from '@/common/localization/i18n'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { formatOffset } from '@/common/options/danmakuOptions/formatOffset'
import { DanmakuLayoutService } from '@/content/player/danmakuLayout/DanmakuLayoutService'
import { AlignmentStrip } from '@/content/player/densityPlot/AlignmentStrip'
import {
  type ChipPosition,
  clampChipBottom,
  DEFAULT_CHIP_POSITION,
  dropChip,
} from '@/content/player/densityPlot/chipPosition'
import {
  computeDensityBins,
  densityBinSize,
} from '@/content/player/densityPlot/computeDensityBins'
import { DanmakuDensityChart } from '@/content/player/densityPlot/DanmakuDensityChart'
import {
  DensityOffsetScrubber,
  type DragMode,
} from '@/content/player/densityPlot/DensityOffsetScrubber'
import { OffsetChip } from '@/content/player/densityPlot/OffsetChip'
import {
  OffsetChipMenu,
  type OffsetChipMenuItem,
} from '@/content/player/densityPlot/OffsetChipMenu'
import { OffsetChipStore } from '@/content/player/densityPlot/offsetChipStore'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { PlayerIdleService } from '@/content/player/idle/PlayerIdleService'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'

const HINT_MS = 4500

export interface DensityOffsetHandlers {
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  hideChip: () => void
}

@injectable('Singleton')
export class DanmakuDensityService {
  private logger: ILogger
  private comments: CommentEntity[] = []
  private currentVideo: HTMLVideoElement | null = null

  private chart: DanmakuDensityChart
  private enabled = false
  private active = false
  private scrubber: DensityOffsetScrubber | null = null
  private readonly chip: OffsetChip
  private readonly menu: OffsetChipMenu
  private readonly strip: AlignmentStrip
  private stripOpen = false
  private chipEnabled = true
  private menuOpen = false
  private readonly chipStore = new OffsetChipStore(location.hostname)
  private chipPosition: ChipPosition = DEFAULT_CHIP_POSITION
  private hovering = false
  private dragging: DragMode | null = null
  private hintChecked = false

  private data: DensityPoint[] = []
  private fineData: DensityPoint[] | null = null
  private chartHeight = 28

  private offsetMs = 0
  private offsetHandlers: DensityOffsetHandlers | null = null

  private resizeObserver: ResizeObserver | null = null
  private idleUnsubscribe: (() => void) | null = null

  private readonly boundHandleTimeUpdate: (event: Event) => void
  private readonly boundHandleSeeked: () => void
  private readonly boundHandleResize: () => void

  constructor(
    @inject(VideoEventService)
    private readonly videoEventService: VideoEventService,
    @inject(DanmakuLayoutService)
    private readonly layoutService: DanmakuLayoutService,
    @inject(PlayerIdleService)
    private readonly playerIdle: PlayerIdleService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[DanmakuDensityService]')
    this.boundHandleTimeUpdate = this.handleTimeUpdate.bind(this)
    this.boundHandleSeeked = this.handleSeeked.bind(this)
    this.boundHandleResize = debounce(this.handleResize.bind(this), 100)
    this.chart = new DanmakuDensityChart(this.layoutService.wrapper, {
      height: this.chartHeight,
      colors: {
        unplayed: 'rgba(255,255,255,0.25)',
        played: 'rgba(255, 255, 255, 0.45)',
      },
    })
    this.chip = new OffsetChip(this.layoutService.uiLayer)
    this.menu = new OffsetChipMenu(this.layoutService.uiLayer, () => {
      this.menuOpen = false
      this.syncVisibility()
    })
    this.strip = new AlignmentStrip(
      this.layoutService.uiLayer,
      {
        getOffset: () => this.offsetMs,
        preview: (offsetMs) => {
          this.setOffset(offsetMs)
          this.offsetHandlers?.preview(offsetMs)
        },
        commit: (offsetMs) => this.offsetHandlers?.commit(offsetMs),
        close: () => {
          this.stripOpen = false
          this.syncVisibility()
        },
      },
      {
        title: i18n.t(
          'densityPlot.stripTitle',
          'Drag the timeline to line up the danmaku'
        ),
        done: i18n.t('densityPlot.stripDone', 'Done'),
        formatOffset: (offsetMs) => this.chipText(offsetMs),
      }
    )
    this.chip.syncHandle.addEventListener('pointerenter', () => {
      this.hovering = true
      this.syncRaised()
      if (!this.dragging && !this.menuOpen) {
        this.chip.flash(
          i18n.t(
            'densityPlot.chipSyncTip',
            'Drag sideways to adjust the time offset · Double-click to reset'
          ),
          2500
        )
      }
    })
    this.chip.syncHandle.addEventListener('pointerleave', () => {
      this.hovering = false
      this.syncRaised()
    })
    this.chip.moveHandle.addEventListener('pointerenter', () => {
      if (!this.dragging && !this.menuOpen) {
        this.chip.flash(
          i18n.t('densityPlot.chipMoveTip', 'Drag to move the control'),
          2500
        )
      }
    })
  }

  enable() {
    this.enabled = true
    this.syncActive()
  }

  disable() {
    this.enabled = false
    this.syncActive()
  }

  setChipEnabled(enabled: boolean) {
    if (this.chipEnabled === enabled) {
      return
    }
    this.chipEnabled = enabled
    if (!this.active) {
      return
    }
    if (enabled) {
      this.mountChip()
      this.syncVisibility()
    } else {
      this.unmountChip()
    }
  }

  setOffsetHandlers(handlers: DensityOffsetHandlers) {
    this.offsetHandlers = handlers
  }

  setOffset(offsetMs: number) {
    if (this.offsetMs === offsetMs) {
      return
    }
    this.offsetMs = offsetMs
    this.chart.setOffset(offsetMs / 1000)
    this.updateChipLabel()
    this.strip.render()
  }

  setComments(comments: CommentEntity[]) {
    this.comments = comments
    this.tryComputeAndRender()
  }

  clear() {
    this.comments = []
    this.data = []
    this.fineData = null
    this.strip.close()
    this.chart.updateData([], 0)
    this.chip.setVisible(false)
  }

  private syncActive() {
    const shouldBeActive = this.enabled
    if (shouldBeActive === this.active) {
      return
    }
    this.active = shouldBeActive
    if (shouldBeActive) {
      this.logger.debug('Showing density plot')
      this.chart.setup()
      this.chart.setOffset(this.offsetMs / 1000)
      if (this.chipEnabled) {
        this.mountChip()
      }
      this.currentVideo ??= this.videoEventService.getVideoElement()
      this.tryComputeAndRender()
      this.setupEventListeners()
    } else {
      this.logger.debug('Hiding density plot')
      this.removeEventListeners()
      this.unmountChip()
      this.chart.teardown()
    }
  }

  private syncVisibility() {
    const visible =
      this.dragging !== null ||
      this.menuOpen ||
      this.stripOpen ||
      this.playerIdle.getActive()
    if (visible) {
      this.chart.show()
    } else {
      this.chart.hide()
    }
    this.chip.setVisible(visible && !this.stripOpen && this.data.length > 0)
    if (visible && this.data.length > 0) {
      void this.maybeShowHint()
    }
  }

  private syncRaised() {
    const raised = this.dragging === 'sync' || (this.hovering && !this.dragging)
    this.chart.setRaised(raised)
    this.chart.setPlayheadLabel(
      raised ? i18n.t('densityPlot.playhead', 'Video position') : null
    )
  }

  private mountChip() {
    this.chip.mount()
    this.chip.setPosition(this.chipPosition)
    this.updateChipLabel()
    this.chip.setTitles(
      i18n.t('densityPlot.chipMoveAria', 'Move the time offset control'),
      i18n.t('densityPlot.chipSyncAria', 'Danmaku time offset')
    )
    this.scrubber ??= new DensityOffsetScrubber({
      node: this.chip.node,
      width: () => this.chart.width(),
      duration: () => this.currentVideo?.duration ?? Number.NaN,
      getOffset: () => this.offsetMs,
      preview: (offsetMs) => {
        this.setOffset(offsetMs)
        this.offsetHandlers?.preview(offsetMs)
      },
      commit: (offsetMs) => {
        this.offsetHandlers?.commit(offsetMs)
      },
      isMoveHandle: (target) =>
        target instanceof Node && this.chip.moveHandle.contains(target),
      setDragging: (mode) => {
        this.dragging = mode
        if (mode === 'move') {
          this.hovering = false
        }
        this.chip.setDragging(mode)
        this.syncRaised()
        this.syncVisibility()
      },
      pull: (dx) => this.chip.pull(dx),
      moveChip: (clientX, clientY) => {
        const { x, y, position } = this.pointerToChip(clientX, clientY)
        this.chip.moveTo(x, y, position)
      },
      dropChip: (clientX, clientY) => {
        this.chipPosition = this.pointerToChip(clientX, clientY).position
        this.chip.dropAt(this.chipPosition)
        void this.chipStore.savePosition(this.chipPosition)
      },
      openMenu: (clientX, clientY) => this.openMenu(clientX, clientY),
      tap: (pointerType) => {
        if (pointerType === 'touch') {
          this.openStrip()
        }
      },
    })
    void this.chipStore.position().then((position) => {
      this.chipPosition = position
      this.applyChipPosition()
    })
  }

  private pointerToChip(clientX: number, clientY: number) {
    const rect = this.layoutService.uiLayer.getBoundingClientRect()
    const x = clientX - rect.left
    const y = clientY - rect.top
    const position = dropChip(
      x,
      y,
      rect.width,
      rect.height,
      this.chip.node.offsetHeight
    )
    return { x, y, position }
  }

  private openMenu(clientX: number, clientY: number) {
    const rect = this.layoutService.uiLayer.getBoundingClientRect()
    const items: OffsetChipMenuItem[] = [
      {
        label: i18n.t('densityPlot.menuHide', 'Hide this control'),
        detail: i18n.t(
          'densityPlot.menuHideDetail',
          'Turn it back on in Player Settings'
        ),
        onSelect: () => this.offsetHandlers?.hideChip(),
      },
    ]
    if (this.offsetMs !== 0) {
      items.unshift({
        label: i18n.t('densityPlot.menuReset', 'Reset time offset'),
        detail: formatOffset(this.offsetMs),
        onSelect: () => {
          this.setOffset(0)
          this.offsetHandlers?.preview(0)
          this.offsetHandlers?.commit(0)
        },
      })
    }
    this.menuOpen = true
    this.chip.hideBubble()
    this.syncVisibility()
    this.menu.open(clientX - rect.left, clientY - rect.top, items)
  }

  private openStrip() {
    const video = this.currentVideo
    if (!video || this.data.length === 0) {
      return
    }
    this.fineData ??= computeDensityBins(this.comments, video.duration, 1)
    this.stripOpen = true
    this.chip.hideBubble()
    this.syncVisibility()
    this.strip.open(this.chipPosition.bottom)
    this.strip.updateData(this.fineData, video.duration)
    this.strip.updateProgress(video.currentTime)
  }

  private unmountChip() {
    this.strip.close()
    this.menu.close()
    this.scrubber?.detach()
    this.scrubber = null
    this.chip.unmount()
  }

  private applyChipPosition() {
    const height = this.layoutService.uiLayer.clientHeight
    const chipHeight = this.chip.node.offsetHeight
    if (height <= 0 || chipHeight <= 0) {
      this.chip.setPosition(this.chipPosition)
      return
    }
    this.chip.setPosition({
      ...this.chipPosition,
      bottom: clampChipBottom(this.chipPosition.bottom, height, chipHeight),
    })
  }

  private chipText(offsetMs: number) {
    if (offsetMs === 0) {
      return i18n.t('densityPlot.chipSync', 'Sync')
    }
    return formatOffset(offsetMs)
  }

  private updateChipLabel() {
    this.chip.setLabel(
      this.chipText(this.offsetMs),
      this.offsetMs !== 0,
      i18n.t('densityPlot.chipAria', 'Danmaku time offset {{offset}}', {
        offset: formatOffset(this.offsetMs),
      })
    )
  }

  private async maybeShowHint() {
    if (this.hintChecked) {
      return
    }
    this.hintChecked = true
    if (await this.chipStore.hintSeen()) {
      return
    }
    this.chart.wiggle()
    this.chip.flash(
      i18n.t(
        'densityPlot.chipHint',
        'Drag sideways to line the danmaku up with the video'
      ),
      HINT_MS
    )
    void this.chipStore.markHintSeen()
  }

  private setupEventListeners() {
    this.videoEventService.addVideoEventListener(
      'timeupdate',
      this.boundHandleTimeUpdate
    )
    this.videoEventService.addVideoEventListener(
      'seeked',
      this.boundHandleSeeked
    )
    this.videoEventService.addVideoEventListener(
      'loadedmetadata',
      this.boundHandleTimeUpdate
    )

    this.idleUnsubscribe = this.playerIdle.subscribe(() => {
      this.syncVisibility()
    })
    this.syncVisibility()

    const videoElement = this.videoEventService.getVideoElement()
    if (videoElement) {
      this.setupVideoResizeObserver(videoElement)
    }
  }

  private removeEventListeners() {
    this.videoEventService.removeVideoEventListener(
      'timeupdate',
      this.boundHandleTimeUpdate
    )
    this.videoEventService.removeVideoEventListener(
      'seeked',
      this.boundHandleSeeked
    )
    this.videoEventService.removeVideoEventListener(
      'loadedmetadata',
      this.boundHandleTimeUpdate
    )
    this.idleUnsubscribe?.()
    this.idleUnsubscribe = null
    this.cleanupVideoResizeObserver()
  }

  private computeBins(duration: number) {
    const binSize = densityBinSize(duration)
    this.data = computeDensityBins(this.comments, duration, binSize)
    this.fineData = null
  }

  private tryComputeAndRender() {
    const active = this.currentVideo
    const duration = active?.duration ?? Number.NaN
    if (!active || !Number.isFinite(duration) || duration <= 0) {
      return
    }

    this.computeBins(duration)
    this.chart.updateData(this.data, duration)
    this.chart.updateProgress(active.currentTime)
    this.syncVisibility()
  }

  private handleSeeked() {
    if (!this.currentVideo) {
      return
    }
    this.chart.updateProgress(this.currentVideo.currentTime)
    this.strip.updateProgress(this.currentVideo.currentTime)
  }

  private handleTimeUpdate(event: Event) {
    const newVideo = event.target as HTMLVideoElement
    if (this.currentVideo !== newVideo) {
      this.currentVideo = newVideo
      this.setupVideoResizeObserver(newVideo)
    }
    if (this.data.length === 0) {
      this.tryComputeAndRender()
    } else {
      this.chart.updateProgress(this.currentVideo.currentTime)
      this.strip.updateProgress(this.currentVideo.currentTime)
    }
  }

  private setupVideoResizeObserver(videoElement: HTMLVideoElement) {
    this.cleanupVideoResizeObserver()

    this.resizeObserver = new ResizeObserver(this.boundHandleResize)
    this.resizeObserver.observe(videoElement)
  }

  private cleanupVideoResizeObserver() {
    if (this.resizeObserver) {
      this.resizeObserver.disconnect()
      this.resizeObserver = null
    }
  }

  private handleResize() {
    this.chart.redraw()
    this.strip.render()
    this.applyChipPosition()
  }
}
