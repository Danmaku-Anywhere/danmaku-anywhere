import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import { debounce } from '@mui/material'
import { inject, injectable } from 'inversify'
import { i18n } from '@/common/localization/i18n'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { formatOffset } from '@/common/options/danmakuOptions/formatOffset'
import { DanmakuLayoutService } from '@/content/player/danmakuLayout/DanmakuLayoutService'
import {
  findBurstOnsets,
  offsetForNearestBurst,
  snapOffsetToBurst,
} from '@/content/player/densityPlot/burstSnap'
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
import { DensityOffsetScrubber } from '@/content/player/densityPlot/DensityOffsetScrubber'
import { OffsetChip } from '@/content/player/densityPlot/OffsetChip'
import { OffsetChipStore } from '@/content/player/densityPlot/offsetChipStore'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { PlayerIdleService } from '@/content/player/idle/PlayerIdleService'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'

const SNAP_TOLERANCE_PX = 8
const NEAREST_BURST_RANGE_SEC = 20
const HINT_MS = 4500

export interface DensityOffsetHandlers {
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
}

@injectable('Singleton')
export class DanmakuDensityService {
  private logger: ILogger
  private comments: CommentEntity[] = []
  private currentVideo: HTMLVideoElement | null = null

  private chart: DanmakuDensityChart
  private enabled = false
  private adjusting = false
  private active = false
  private scrubber: DensityOffsetScrubber | null = null
  private readonly chip: OffsetChip
  private readonly chipStore = new OffsetChipStore(location.hostname)
  private chipPosition: ChipPosition = DEFAULT_CHIP_POSITION
  private hovering = false
  private dragging = false
  private hintChecked = false

  private data: DensityPoint[] = []
  private onsets: number[] = []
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
    this.chip.node.addEventListener('pointerenter', () => {
      this.hovering = true
      this.syncRaised()
      if (!this.adjusting) {
        this.chip.flash(this.chipTip(), 2500)
      }
    })
    this.chip.node.addEventListener('pointerleave', () => {
      this.hovering = false
      this.syncRaised()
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

  isAdjusting() {
    return this.adjusting
  }

  setAdjusting(adjusting: boolean) {
    if (this.adjusting === adjusting) {
      return
    }
    this.adjusting = adjusting
    this.logger.debug(
      adjusting ? 'Entering offset adjust' : 'Leaving offset adjust'
    )
    this.syncActive()
    this.scrubber?.setKeyboard(adjusting)
    this.chip.setPinned(
      adjusting,
      i18n.t(
        'densityPlot.chipAdjustTip',
        '← → nudge · S snaps a burst to the playhead · Esc to finish'
      )
    )
    this.syncRaised()
    this.syncVisibility()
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
  }

  setComments(comments: CommentEntity[]) {
    this.comments = comments
    this.tryComputeAndRender()
  }

  clear() {
    this.setAdjusting(false)
    this.comments = []
    this.data = []
    this.onsets = []
    this.chart.updateData([], 0)
    this.chip.setVisible(false)
  }

  private syncActive() {
    const shouldBeActive = this.enabled || this.adjusting
    if (shouldBeActive === this.active) {
      return
    }
    this.active = shouldBeActive
    if (shouldBeActive) {
      this.logger.debug('Showing density plot')
      this.chart.setup()
      this.chart.setOffset(this.offsetMs / 1000)
      this.mountChip()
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
      this.adjusting || this.dragging || this.playerIdle.getActive()
    if (visible) {
      this.chart.show()
    } else {
      this.chart.hide()
    }
    this.chip.setVisible(visible && this.data.length > 0)
    if (visible && this.data.length > 0) {
      void this.maybeShowHint()
    }
  }

  private syncRaised() {
    this.chart.setRaised(this.adjusting || this.hovering || this.dragging)
  }

  private mountChip() {
    this.chip.mount()
    this.chip.setPosition(this.chipPosition)
    this.updateChipLabel()
    this.scrubber ??= new DensityOffsetScrubber({
      node: this.chip.node,
      width: () => this.chart.width(),
      duration: () => this.currentVideo?.duration ?? Number.NaN,
      getOffset: () => this.offsetMs,
      snap: (offsetMs, free) => this.snap(offsetMs, free),
      nearestBurst: () => {
        const time = this.currentVideo?.currentTime
        if (time === undefined) {
          return null
        }
        return offsetForNearestBurst(
          this.offsetMs,
          this.onsets,
          time,
          NEAREST_BURST_RANGE_SEC
        )
      },
      preview: (offsetMs) => {
        this.setOffset(offsetMs)
        this.offsetHandlers?.preview(offsetMs)
      },
      commit: (offsetMs) => {
        this.offsetHandlers?.commit(offsetMs)
      },
      setDragging: (dragging) => {
        this.dragging = dragging
        this.chip.setDragging(dragging)
        if (!dragging) {
          this.chart.setSnapped(false)
        }
        this.syncRaised()
        this.syncVisibility()
      },
      moveChip: (clientX, clientY) => {
        const rect = this.layoutService.uiLayer.getBoundingClientRect()
        this.chip.moveTo(clientX - rect.left, clientY - rect.top)
      },
      dropChip: (clientX, clientY) => {
        const rect = this.layoutService.uiLayer.getBoundingClientRect()
        this.chipPosition = dropChip(
          clientX - rect.left,
          clientY - rect.top,
          rect.width,
          rect.height,
          this.chip.node.offsetHeight
        )
        this.chip.setPosition(this.chipPosition)
        void this.chipStore.savePosition(this.chipPosition)
      },
      exit: () => this.setAdjusting(false),
    })
    this.scrubber.setKeyboard(this.adjusting)
    void this.chipStore.position().then((position) => {
      this.chipPosition = position
      this.applyChipPosition()
    })
  }

  private unmountChip() {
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

  private snap(offsetMs: number, free: boolean): number {
    const video = this.currentVideo
    const width = this.chart.width()
    if (free || !video || width <= 0 || !(video.duration > 0)) {
      this.chart.setSnapped(false)
      return offsetMs
    }
    const tolerance = (SNAP_TOLERANCE_PX / width) * video.duration
    const result = snapOffsetToBurst(
      offsetMs,
      this.onsets,
      video.currentTime,
      tolerance
    )
    this.chart.setSnapped(result.snapped)
    return result.offsetMs
  }

  private updateChipLabel() {
    const shifted = this.offsetMs !== 0
    const text = shifted
      ? formatOffset(this.offsetMs)
      : i18n.t('densityPlot.chipSync', 'Sync')
    this.chip.setLabel(
      text,
      shifted,
      i18n.t('densityPlot.chipAria', 'Danmaku offset {{offset}}', {
        offset: formatOffset(this.offsetMs),
      })
    )
  }

  private chipTip() {
    return i18n.t(
      'densityPlot.chipTip',
      'Drag sideways to sync danmaku · drag up or down to move · double-click to reset'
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
        'Drag this to line the danmaku up with the video'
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
    this.onsets = findBurstOnsets(this.comments, this.data, binSize)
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
    this.applyChipPosition()
  }
}
