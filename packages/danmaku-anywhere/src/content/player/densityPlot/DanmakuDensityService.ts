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
  dropChip,
  resolveChipPosition,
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
import { formatEpisodeTime } from '@/content/player/densityPlot/formatTime'
import { OffsetChip } from '@/content/player/densityPlot/OffsetChip'
import {
  OffsetChipMenu,
  type OffsetChipMenuItem,
} from '@/content/player/densityPlot/OffsetChipMenu'
import { OffsetChipStore } from '@/content/player/densityPlot/offsetChipStore'
import {
  applyOffset,
  type OffsetTarget,
} from '@/content/player/densityPlot/OffsetGesture'
import {
  clampSegmentStart,
  SegmentDrag,
  type SegmentTarget,
} from '@/content/player/densityPlot/SegmentDrag'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { PlayerIdleService } from '@/content/player/idle/PlayerIdleService'
import { EpisodeClock } from '@/content/player/segment/EpisodeClock'
import { VideoEventService } from '@/content/player/videoEvent/VideoEventService'

const HINT_MS = 4500
const REVEAL_MS = 3000
const KEY_ADJUST_MS = 1200
const KEY_STEP_SEC = 1
const KEY_FAST_STEP_SEC = 10
// The alignment strip is about half this tall, and the chip opens it in place.
const MIN_PLAYER_WIDTH = 360
const MIN_PLAYER_HEIGHT = 240

function altKeyName() {
  return /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'Option' : 'Alt'
}

export interface DensityOffsetHandlers {
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  hideChip: () => void
  previewSegmentStart: (startSec: number) => void
  /** null leaves segment mode. */
  commitSegmentStart: (startSec: number | null) => void
  stepSegmentOverlap: (stepSec: number) => void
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
  private readonly offsetTarget: OffsetTarget = {
    getOffset: () => this.offsetMs,
    preview: (offsetMs) => this.previewOffset(offsetMs),
    commit: (offsetMs) => this.offsetHandlers?.commit(offsetMs),
  }
  private readonly segmentTarget: SegmentTarget = {
    getStart: () => this.episodeClock.startSec,
    preview: (startSec) => {
      // A drag can outlast the mode, and must not turn it back on.
      if (this.episodeClock.isSegmented) {
        this.offsetHandlers?.previewSegmentStart(startSec)
      }
    },
    commit: (startSec) => {
      if (this.episodeClock.isSegmented) {
        this.offsetHandlers?.commitSegmentStart(startSec)
      }
    },
  }
  private segmented = false
  private lastCommentSec = 0
  private revealTimer: ReturnType<typeof setTimeout> | undefined
  private keyTimer: ReturnType<typeof setTimeout> | undefined
  private readonly chip: OffsetChip
  private readonly menu: OffsetChipMenu
  private readonly strip: AlignmentStrip
  private chipEnabled = true
  private menuOpen = false
  private readonly chipStore: OffsetChipStore
  private savedChipPosition: ChipPosition | null = null
  private chipPositionChanged = false
  private hovering = false
  private dragging: DragMode | null = null
  private hintChecked = false

  private data: DensityPoint[] = []
  private chartHeight = 28

  private offsetMs = 0
  private offsetHandlers: DensityOffsetHandlers | null = null

  private resizeObserver: ResizeObserver | null = null
  private idleUnsubscribe: (() => void) | null = null

  private readonly boundHandleTimeUpdate: (event: Event) => void
  private readonly boundHandleLoaded: (event: Event) => void
  private readonly boundHandleSeeked: () => void
  private readonly boundHandleResize: () => void

  constructor(
    @inject(VideoEventService)
    private readonly videoEventService: VideoEventService,
    @inject(DanmakuLayoutService)
    private readonly layoutService: DanmakuLayoutService,
    @inject(PlayerIdleService)
    private readonly playerIdle: PlayerIdleService,
    @inject(EpisodeClock) private readonly episodeClock: EpisodeClock,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[DanmakuDensityService]')
    this.chipStore = new OffsetChipStore(location.hostname)
    this.boundHandleTimeUpdate = this.handleTimeUpdate.bind(this)
    this.boundHandleLoaded = this.handleLoaded.bind(this)
    this.boundHandleSeeked = this.handleSeeked.bind(this)
    this.boundHandleResize = debounce(this.handleResize.bind(this), 100)
    this.episodeClock.onChange(() => this.handleSegmentChange())
    this.chart = new DanmakuDensityChart(this.layoutService.wrapper, {
      height: this.chartHeight,
      colors: {
        unplayed: 'rgba(255,255,255,0.25)',
        played: 'rgba(255, 255, 255, 0.45)',
      },
    })
    this.chip = new OffsetChip(this.layoutService.uiLayer)
    this.menu = new OffsetChipMenu(
      this.layoutService.uiLayer,
      (restoreFocus) => {
        this.menuOpen = false
        this.chip.setMenuOpen(false)
        if (restoreFocus && this.chip.node.isConnected) {
          this.chip.optionsButton.focus()
        }
        this.syncVisibility()
      }
    )
    this.strip = new AlignmentStrip(
      this.layoutService.uiLayer,
      {
        ...this.offsetTarget,
        getCurrentTime: () => this.currentVideo?.currentTime ?? 0,
        isPlaying: () => this.isVideoPlaying(),
        close: () => {
          this.syncVisibility()
        },
      },
      {
        title: i18n.t(
          'densityPlot.stripTitle',
          'Drag the curve to line up the danmaku'
        ),
        done: i18n.t('densityPlot.stripDone', 'Done'),
        reset: i18n.t('densityPlot.menuReset', 'Reset offset'),
        resetHint: i18n.t(
          'densityPlot.stripResetHint',
          'Double-click or double-tap to reset'
        ),
        zoomIn: i18n.t('densityPlot.stripZoomIn', 'Zoom in'),
        zoomOut: i18n.t('densityPlot.stripZoomOut', 'Zoom out'),
        zoomToggle: i18n.t(
          'densityPlot.stripZoomToggle',
          'Switch between 20 seconds and the whole video'
        ),
        wholeVideo: i18n.t('densityPlot.stripWholeVideo', 'All'),
        before: (time) =>
          i18n.t('densityPlot.stripBefore', '‹ {{time}} before', { time }),
        after: (time) =>
          i18n.t('densityPlot.stripAfter', '{{time}} after ›', { time }),
        formatOffset: (offsetMs) =>
          offsetMs === 0 ? '0s' : formatOffset(offsetMs),
      }
    )
    this.chip.syncHandle.addEventListener('pointerenter', (event) => {
      this.hovering = true
      this.syncRaised()
      this.hint(event, this.syncTip())
    })
    this.chip.syncHandle.addEventListener('pointerleave', () => {
      this.hovering = false
      this.syncRaised()
      this.endHint()
    })
    this.chip.syncHandle.addEventListener('keydown', (event) =>
      this.handleSyncKey(event)
    )
    this.chip.moveHandle.addEventListener('pointerenter', (event) => {
      this.hint(event, i18n.t('densityPlot.chipMoveTip', 'Drag to move'))
    })
    this.chip.moveHandle.addEventListener('pointerleave', () => this.endHint())
    this.chip.optionsButton.addEventListener('pointerenter', (event) => {
      this.hint(event, i18n.t('densityPlot.chipOptionsTip', 'More options'))
    })
    this.chip.optionsButton.addEventListener('pointerleave', () =>
      this.endHint()
    )
    this.chip.optionsButton.addEventListener('click', (event) => {
      event.stopPropagation()
      if (this.menu.isOpen()) {
        this.menu.close()
        return
      }
      this.openMenu()
    })
  }

  private syncTip() {
    if (this.segmented) {
      return i18n.t(
        'densityPlot.segmentTip',
        'Segment mode · Drag sideways to set where in the episode this video starts'
      )
    }
    return i18n.t(
      'densityPlot.chipSyncTip',
      'Drag sideways to adjust the time offset · Double-click to reset'
    )
  }

  private hint(event: PointerEvent, text: string) {
    if (this.dragging || this.menuOpen || event.pointerType !== 'mouse') {
      return
    }
    this.chip.hint(text)
  }

  private endHint() {
    if (this.dragging === 'sync') {
      return
    }
    this.chip.hideBubble()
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
    this.syncChip()
  }

  /** Segment mode shows the chip whatever the setting, or nothing could end it. */
  private syncChip() {
    const wanted = this.active && (this.chipEnabled || this.segmented)
    if (wanted === (this.scrubber !== null)) {
      return
    }
    if (wanted) {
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
    this.applyChartOffset()
    this.updateChipLabel()
    this.strip.render()
  }

  /** Segment mode leaves the saved offset out. */
  private applyChartOffset() {
    this.chart.setOffset(this.segmented ? 0 : this.offsetMs / 1000)
  }

  private handleSegmentChange() {
    this.currentVideo =
      this.videoEventService.getVideoElement() ?? this.currentVideo
    const { isSegmented } = this.episodeClock
    if (isSegmented !== this.segmented) {
      this.segmented = isSegmented
      this.menu.close()
      this.strip.close()
      this.applyChartOffset()
      this.syncActive()
      this.syncChip()
    }
    this.updateChipLabel()
    this.menu.refresh()
    if (this.isAdjustingSegment()) {
      this.markSegment()
      return
    }
    this.tryComputeAndRender()
    this.reveal()
  }

  /** Shows the chip for a moment, so that a new start does not go unnoticed. */
  private reveal() {
    clearTimeout(this.revealTimer)
    this.revealTimer = undefined
    if (this.segmented) {
      this.revealTimer = setTimeout(() => {
        this.revealTimer = undefined
        this.syncVisibility()
      }, REVEAL_MS)
    }
    this.syncVisibility()
  }

  /** While the start is being set, the curve spans the whole episode. */
  private isAdjustingSegment() {
    return (
      this.segmented &&
      (this.dragging === 'sync' || this.keyTimer !== undefined)
    )
  }

  private episodeSec() {
    const duration = this.currentVideo?.duration ?? 0
    return Math.max(
      this.lastCommentSec,
      Number.isFinite(duration) ? duration : 0
    )
  }

  private markSegment() {
    const video = this.currentVideo
    if (!video?.duration || !this.isAdjustingSegment()) {
      this.chart.setSegment(null)
      return
    }
    const { startSec } = this.episodeClock
    this.chart.setSegment({ startSec, endSec: startSec + video.duration })
    this.updateProgress()
  }

  private updateProgress() {
    const time = this.currentVideo?.currentTime ?? 0
    this.chart.updateProgress(
      this.isAdjustingSegment() ? this.episodeClock.toEpisodeTime(time) : time
    )
  }

  private handleSyncKey(event: KeyboardEvent) {
    const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!this.segmented || direction === undefined) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const wasAdjusting = this.isAdjustingSegment()
    clearTimeout(this.keyTimer)
    this.keyTimer = setTimeout(() => {
      this.keyTimer = undefined
      this.syncRaised()
      this.tryComputeAndRender()
    }, KEY_ADJUST_MS)
    if (!wasAdjusting) {
      this.syncRaised()
      this.tryComputeAndRender()
    }
    const step = event.shiftKey ? KEY_FAST_STEP_SEC : KEY_STEP_SEC
    const startSec = clampSegmentStart(
      this.episodeClock.startSec + direction * step,
      this.episodeSec()
    )
    this.segmentTarget.preview(startSec)
    this.segmentTarget.commit(startSec)
  }

  private previewOffset(offsetMs: number) {
    this.setOffset(offsetMs)
    this.offsetHandlers?.preview(offsetMs)
  }

  setComments(comments: CommentEntity[]) {
    this.comments = comments
    this.lastCommentSec = comments.reduce(
      (last, comment) => Math.max(last, Number.parseFloat(comment.p) || 0),
      0
    )
    this.tryComputeAndRender()
    this.reveal()
  }

  clear() {
    this.comments = []
    this.data = []
    this.menu.close()
    this.strip.close()
    clearTimeout(this.revealTimer)
    this.revealTimer = undefined
    this.chart.updateData([], 0)
    this.chip.setVisible(false)
  }

  private syncActive() {
    const shouldBeActive = this.enabled || this.segmented
    if (shouldBeActive === this.active) {
      return
    }
    this.active = shouldBeActive
    if (shouldBeActive) {
      this.logger.debug('Showing density plot')
      this.chart.setup()
      this.applyChartOffset()
      this.syncChip()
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
      this.strip.isOpen() ||
      this.revealTimer !== undefined ||
      this.keyTimer !== undefined ||
      this.playerIdle.getActive()
    if (visible) {
      this.chart.show()
    } else {
      this.chart.hide()
    }
    const fits = this.playerFits()
    if (!fits) {
      this.menu.close()
      this.strip.close()
    }
    const chipVisible =
      visible && fits && !this.strip.isOpen() && this.data.length > 0
    this.chip.setVisible(chipVisible)
    if (chipVisible && !this.dragging) {
      this.applyChipPosition()
    }
    if (chipVisible) {
      void this.maybeShowHint()
    }
  }

  private playerFits() {
    const { clientWidth, clientHeight } = this.layoutService.uiLayer
    return clientWidth >= MIN_PLAYER_WIDTH && clientHeight >= MIN_PLAYER_HEIGHT
  }

  private syncRaised() {
    const raised =
      this.dragging === 'sync' ||
      this.keyTimer !== undefined ||
      (this.hovering && !this.dragging)
    this.chart.setRaised(raised)
    this.chart.setPlayheadLabel(
      raised ? i18n.t('densityPlot.playhead', 'Video position') : null
    )
  }

  private mountChip() {
    this.chip.mount()
    this.applyChipPosition()
    this.updateChipLabel()
    this.scrubber ??= new DensityOffsetScrubber({
      node: this.chip.node,
      width: () => this.chart.width(),
      duration: () => this.currentVideo?.duration ?? Number.NaN,
      ...this.offsetTarget,
      startSegmentDrag: (start) => {
        if (!this.segmented) {
          return null
        }
        return new SegmentDrag(this.segmentTarget, start, () => ({
          width: this.chart.width(),
          episodeSec: this.episodeSec(),
        }))
      },
      resetOffset: () => {
        if (!this.segmented) {
          applyOffset(this.offsetTarget, 0)
        }
      },
      isMoveHandle: (target) =>
        target instanceof Node && this.chip.moveHandle.contains(target),
      isButton: (target) =>
        target instanceof Node && this.chip.optionsButton.contains(target),
      setDragging: (mode, pointerType) => this.setDragging(mode, pointerType),
      setFine: (fine) => this.showDragHint(fine),
      pull: (dx) => this.chip.pull(dx),
      grabChip: () => this.chip.grab(),
      moveChip: (dx, dy) => {
        this.chip.moveBy(dx, dy)
        this.chip.showDocks(this.chipDropPosition())
      },
      dropChip: (dx, dy) => {
        this.chip.moveBy(dx, dy)
        const position = this.chipDropPosition()
        this.savedChipPosition = position
        this.chipPositionChanged = true
        this.chip.dropAt(position)
        void this.chipStore.savePosition(position)
      },
      cancelMove: () => this.chip.dropAt(this.chipPosition()),
      menu: {
        isOpen: () => this.menu.isOpen(),
        open: () => this.openMenu(),
        close: () => this.menu.close(),
      },
      tap: (pointerType) => {
        if (pointerType === 'touch' && !this.segmented) {
          this.openStrip()
        }
      },
    })
    void this.chipStore.position().then((position) => {
      if (this.chipPositionChanged) {
        return
      }
      this.savedChipPosition = position
      this.applyChipPosition()
    })
  }

  private setDragging(mode: DragMode | null, pointerType: string) {
    const previous = this.dragging
    this.dragging = mode
    if (mode !== null) {
      this.menu.close()
    }
    if (mode === 'move') {
      this.hovering = false
    }
    if (mode === 'sync' && pointerType === 'mouse') {
      this.showDragHint(false)
    }
    if (previous === 'sync' && mode === null) {
      this.chip.hideBubble()
    }
    this.chip.setDragging(mode)
    this.syncRaised()
    if (this.segmented) {
      if (mode === 'sync') {
        this.chip.syncHandle.focus({ preventScroll: true })
      }
      this.tryComputeAndRender()
    }
    this.syncVisibility()
  }

  private showDragHint(fine: boolean) {
    if (this.segmented) {
      this.chip.hideBubble()
      return
    }
    if (fine) {
      this.chip.showBubble(i18n.t('densityPlot.chipFine', 'Fine adjustment'))
      return
    }
    this.chip.showBubble(
      i18n.t('densityPlot.chipFineHint', 'Hold {{key}} for fine adjustment', {
        key: altKeyName(),
      })
    )
  }

  private chipDropPosition() {
    const { clientWidth, clientHeight } = this.layoutService.uiLayer
    const { x, y } = this.chip.center()
    return dropChip(
      x,
      y,
      clientWidth,
      clientHeight,
      this.chip.node.offsetHeight
    )
  }

  private openMenu() {
    if (this.dragging || this.scrubber?.isDragging()) {
      return
    }
    this.menuOpen = true
    this.chip.hideBubble()
    this.chip.setMenuOpen(true)
    this.syncVisibility()
    this.menu.open(
      this.chip.node,
      this.chipPosition().side,
      i18n.t('densityPlot.chipOptionsAria', 'Time offset options'),
      this.menuItems()
    )
  }

  private menuItems(): OffsetChipMenuItem[] {
    const resetPosition = {
      label: i18n.t('densityPlot.menuResetPosition', 'Reset position'),
      disabled: this.savedChipPosition === null,
      onSelect: () => this.resetChipPosition(),
    }
    if (this.segmented) {
      return [
        {
          label: i18n.t('densityPlot.segmentOff', 'Exit segment mode'),
          onSelect: () => this.offsetHandlers?.commitSegmentStart(null),
        },
        this.overlapStepper(),
        'separator',
        resetPosition,
      ]
    }
    return [
      {
        label: i18n.t('densityPlot.menuOpenStrip', 'Open alignment view'),
        disabled: !this.canOpenStrip(),
        onSelect: () => this.openStrip(),
      },
      {
        label: i18n.t('densityPlot.menuReset', 'Reset offset'),
        detail: this.offsetMs === 0 ? undefined : formatOffset(this.offsetMs),
        disabled: this.offsetMs === 0,
        onSelect: () => applyOffset(this.offsetTarget, 0),
      },
      resetPosition,
      'separator',
      {
        label: i18n.t('densityPlot.segmentOn', 'Turn on segment mode'),
        title: i18n.t(
          'densityPlot.segmentOnDetail',
          'For an episode split into several videos: danmaku carry on from one to the next'
        ),
        onSelect: () => this.offsetHandlers?.commitSegmentStart(0),
      },
      'separator',
      {
        label: i18n.t('densityPlot.menuHide', 'Hide this control'),
        title: i18n.t(
          'densityPlot.menuHideDetail',
          'Turn it back on in Player Settings'
        ),
        onSelect: () => this.offsetHandlers?.hideChip(),
      },
    ]
  }

  private overlapStepper(): OffsetChipMenuItem {
    return {
      kind: 'stepper',
      label: i18n.t('densityPlot.segmentOverlap', 'Overlap per part'),
      title: i18n.t(
        'densityPlot.segmentOverlapDetail',
        'How many seconds each video repeats from the one before'
      ),
      lessLabel: i18n.t(
        'densityPlot.segmentOverlapLess',
        'Overlap 1 second less'
      ),
      moreLabel: i18n.t(
        'densityPlot.segmentOverlapMore',
        'Overlap 1 second more'
      ),
      value: () => {
        const seconds = this.episodeClock.overlapSec
        return {
          text: i18n.t('densityPlot.segmentOverlapValue', '{{seconds}}s', {
            seconds,
          }),
          atMin: seconds === 0,
        }
      },
      onStep: (step) => this.offsetHandlers?.stepSegmentOverlap(step),
    }
  }

  private resetChipPosition() {
    this.savedChipPosition = null
    this.chipPositionChanged = true
    this.chip.dropAt(this.chipPosition())
    void this.chipStore.clearPosition()
  }

  private canOpenStrip() {
    const video = this.currentVideo
    return !!video && this.data.length > 0 && Number.isFinite(video.duration)
  }

  private openStrip() {
    const video = this.currentVideo
    if (!video || !this.canOpenStrip()) {
      return
    }
    this.menu.close()
    this.chip.hideBubble()
    this.strip.open(
      this.chipPosition().bottom,
      this.stripData(video.duration),
      video.duration,
      video.currentTime
    )
    this.syncVisibility()
  }

  private isVideoPlaying() {
    const video = this.currentVideo
    if (!video) {
      return false
    }
    return !video.paused && !video.ended
  }

  private stripData(duration: number) {
    return computeDensityBins(this.comments, duration, 1)
  }

  private unmountChip() {
    this.strip.close()
    this.menu.close()
    this.scrubber?.detach()
    this.scrubber = null
    this.chip.unmount()
  }

  private chipPosition() {
    return resolveChipPosition(
      this.savedChipPosition,
      this.layoutService.uiLayer.clientHeight,
      this.chip.node.offsetHeight
    )
  }

  private applyChipPosition() {
    this.chip.setPosition(this.chipPosition())
  }

  private chipText(offsetMs: number) {
    if (offsetMs === 0) {
      return i18n.t('densityPlot.chipSync', 'Sync')
    }
    return formatOffset(offsetMs)
  }

  private updateChipLabel() {
    const { segmented } = this
    this.chip.setSegmented(
      segmented ? i18n.t('densityPlot.segmentPrefix', 'Seg') : null
    )
    this.chip.setTitles(
      i18n.t('densityPlot.chipMoveAria', 'Move the time offset control'),
      segmented
        ? i18n.t(
            'densityPlot.segmentAria',
            'Where in the episode this video starts'
          )
        : i18n.t('densityPlot.chipSyncAria', 'Danmaku time offset'),
      i18n.t('densityPlot.chipOptionsAria', 'Time offset options')
    )
    if (segmented) {
      const start = formatEpisodeTime(this.episodeClock.startSec)
      this.chip.setLabel(start, false, start)
      return
    }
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
    const touch = window.matchMedia('(pointer: coarse)').matches
    const hint = touch
      ? i18n.t(
          'densityPlot.chipHintTouch',
          'Tap to line up the danmaku · ⋮ for more'
        )
      : i18n.t('densityPlot.chipHint', 'Drag sideways to line up the danmaku')
    this.chip.flash(hint, HINT_MS)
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
      this.boundHandleLoaded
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
      this.boundHandleLoaded
    )
    this.idleUnsubscribe?.()
    this.idleUnsubscribe = null
    this.cleanupVideoResizeObserver()
  }

  private computeBins(duration: number, startSec: number) {
    const binSize = densityBinSize(duration)
    this.data = computeDensityBins(this.comments, duration, binSize, startSec)
    if (this.strip.isOpen()) {
      this.strip.updateData(this.stripData(duration), duration)
    }
  }

  private tryComputeAndRender() {
    const active = this.currentVideo
    const duration = active?.duration ?? Number.NaN
    if (!active || !Number.isFinite(duration) || duration <= 0) {
      return
    }

    const adjusting = this.isAdjustingSegment()
    const span = adjusting ? this.episodeSec() : duration
    this.computeBins(span, adjusting ? 0 : this.episodeClock.startSec)
    this.chart.updateData(this.data, span)
    this.markSegment()
    this.updateProgress()
    this.syncVisibility()
  }

  private handleSeeked() {
    if (!this.currentVideo) {
      return
    }
    this.updateProgress()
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
      this.updateProgress()
      this.strip.updateProgress(this.currentVideo.currentTime)
    }
  }

  private handleLoaded(event: Event) {
    this.handleTimeUpdate(event)
    if (this.segmented) {
      this.tryComputeAndRender()
      this.reveal()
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
    if (this.strip.isOpen()) {
      this.strip.place(this.chipPosition().bottom)
    }
    this.strip.render()
    this.applyChipPosition()
    this.syncVisibility()
  }
}
