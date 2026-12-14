import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import {
  createTimeline,
  type TimelineDanmaku,
  type TimelineItem,
  type TimelineManager,
} from '@mr-quin/danmu'
import { compile, createGroupStore } from './collapse/compile'
import type {
  BumpEvent,
  CollapseAnnotation,
  CompileResult,
  Decision,
} from './collapse/types'
import { mapIter, sampleByTime } from './iterator'
import { occlusionMaskPlacement } from './occlusionMask'
import { type DanmakuOptions, DEFAULT_DANMAKU_OPTIONS } from './options'
import { type ParsedComment, transformComment } from './parser'
import { deepEqual } from './utils'

/** How long a top or bottom comment stays, and the collapse window. */
export const STAGE_DURATION_MS = 5000
const RUN_SEC_AT_SPEED_1 = 10
const PILL_PADDING_PX = 20
const TEXT_SHADOW_PX = 2

/** Seconds a scrolling comment takes to cross the stage at `speed`. */
export function runSeconds(speed: number) {
  return RUN_SEC_AT_SPEED_1 / Math.max(speed, 0.1)
}

export type DanmakuRenderProps = {
  text: string
  styles: Record<string, string>
  mode: ParsedComment['mode']
  color: string
  gradient?: ParsedComment['gradient']
  collapse?: CollapseAnnotation
}

/** Fills a danmaku's node; the function it returns runs when the node goes. */
export type DanmakuRenderFn = (
  node: HTMLElement,
  props: DanmakuRenderProps
) => void | (() => void)

export interface DanmakuStats {
  total: number
  dropped: number
  onScreen: number
}

function latestCountAt(headBumps: BumpEvent[], t: number): number {
  let lo = 0
  let hi = headBumps.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (headBumps[mid].atSec <= t) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo > 0 ? headBumps[lo - 1].count : 0
}

function scrolling(
  comment: ParsedComment,
  width: number
): TimelineItem<ParsedComment> {
  // danmu's 'right' direction enters from the right edge.
  const direction = comment.mode === 'ltr' ? 'left' : 'right'
  return { data: comment, time: comment.time, kind: 'scroll', direction, width }
}

export class DanmakuRenderer {
  timeline?: TimelineManager<ParsedComment>
  container?: HTMLElement
  media?: HTMLMediaElement
  comments: CommentEntity[] = []
  config: DanmakuOptions = DEFAULT_DANMAKU_OPTIONS
  created = false
  private occlusionMaskUrl?: string

  private parsedComments: ParsedComment[] = []
  private decisions: Decision[] = []
  private bumpsByHead = new Map<number, BumpEvent[]>()
  private heads: number[] = []
  private annotations = new Map<number, CollapseAnnotation>()
  private cleanups = new Map<TimelineDanmaku<ParsedComment>, () => void>()
  private measureContext?: CanvasRenderingContext2D | null

  constructor(public render: DanmakuRenderFn) {}

  create(
    container: HTMLElement,
    media: HTMLMediaElement,
    comments: CommentEntity[],
    config?: Partial<DanmakuOptions>
  ): void {
    if (this.created) {
      this.destroy()
    }

    this.container = container
    this.media = media
    this.comments = comments
    this.config = this.mergeConfig(config)

    const commentGenerator = mapIter(comments, (comment) =>
      transformComment(comment, 0)
    )
    const sampledGenerator = sampleByTime(
      Array.from(commentGenerator)
        .filter((comment) => comment !== null)
        .toSorted((a, b) => a.time - b.time)
        .values(),
      Number.POSITIVE_INFINITY,
      (item) => item.time
    )
    this.parsedComments = Array.from(sampledGenerator)
    this.runCompile()

    const timeline = createTimeline<ParsedComment>({
      ...this.layoutOptions(),
      gap: 0,
      plugin: {
        $createNode: (danmaku, node) => this.renderNode(danmaku, node),
        $destroyed: (danmaku) => {
          const cleanup = this.cleanups.get(danmaku)
          this.cleanups.delete(danmaku)
          cleanup?.()
        },
      },
    })
    this.timeline = timeline
    timeline.mount(container)
    this.setArea()
    this.applyContainerStyles()
    if (this.occlusionMaskUrl) {
      this.applyOcclusionMask()
    }
    timeline.setOffset(this.config.offset / 1000)
    timeline.setTimeline(this.buildItems())
    timeline.setClock({
      time: () => media.currentTime,
      playing: () => !media.paused,
      rate: () => media.playbackRate,
    })
    media.addEventListener('timeupdate', this.syncCounts)
    media.addEventListener('seeked', this.syncCounts)
    this.applyVisibility()

    this.created = true
  }

  updateConfig(config: Partial<DanmakuOptions>): void {
    const prevConfig = this.config
    this.config = this.mergeConfig(config)

    const timeline = this.timeline
    if (!timeline) {
      return
    }

    const compileChanged =
      !deepEqual(prevConfig.collapse, this.config.collapse) ||
      !deepEqual(prevConfig.filters, this.config.filters) ||
      prevConfig.speed !== this.config.speed
    const itemsChanged =
      compileChanged ||
      !deepEqual(prevConfig.specialComments, this.config.specialComments) ||
      prevConfig.style.fontSize !== this.config.style.fontSize ||
      prevConfig.style.fontFamily !== this.config.style.fontFamily

    if (compileChanged) {
      this.runCompile()
    }
    if (!deepEqual(prevConfig.area, this.config.area)) {
      this.setArea()
    }
    if (prevConfig.show !== this.config.show) {
      this.applyVisibility()
    }
    if (prevConfig.offset !== this.config.offset) {
      this.setOffset(this.config.offset)
    }
    timeline.updateOptions(this.layoutOptions())
    if (itemsChanged) {
      timeline.setTimeline(this.buildItems())
    }
    this.applyContainerStyles()
  }

  /**
   * Shows the danmaku `offsetMs` later than their timestamps (earlier when
   * negative). Cheap enough to call on every pointer move of a drag.
   */
  setOffset(offsetMs: number): void {
    this.config = { ...this.config, offset: offsetMs }
    this.timeline?.setOffset(offsetMs / 1000)
    this.syncCounts()
  }

  stats(): DanmakuStats {
    if (!this.timeline) {
      return { total: 0, dropped: 0, onScreen: 0 }
    }
    const { total, dropped, view } = this.timeline.stats()
    return { total, dropped, onScreen: view }
  }

  private layoutOptions() {
    return {
      trackHeight: this.config.trackHeight,
      overlap: this.config.overlap / 100,
      distribution: this.config.distribution,
      limits: { view: this.config.maxOnScreen },
      duration: runSeconds(this.config.speed) * 1000,
      fixedDuration: STAGE_DURATION_MS,
    }
  }

  private runCompile(): void {
    const result: CompileResult = compile(this.parsedComments, {
      filters: this.config.filters,
      collapse: this.config.collapse,
      stageDurationSec:
        STAGE_DURATION_MS / 1000 / Math.max(this.config.speed, 0.1),
    })
    this.decisions = result.decisions
    this.heads = result.heads
    this.bumpsByHead = new Map(result.bumpsByHead)
    this.annotations.clear()
    for (const headIndex of this.heads) {
      const decision = this.decisions[headIndex]
      if (decision?.kind !== 'head') {
        continue
      }
      this.annotations.set(headIndex, {
        label: decision.label,
        pulse: decision.pulse,
        store: createGroupStore(),
        headIndex,
      })
    }
  }

  private buildItems(): TimelineItem<ParsedComment>[] {
    const items: TimelineItem<ParsedComment>[] = []
    this.parsedComments.forEach((comment, index) => {
      const decision = this.decisions[index]
      if (!decision) {
        return
      }
      switch (decision.kind) {
        case 'block':
        case 'dedupe':
        case 'absorbed':
          return
        case 'head': {
          const annotation = this.annotations.get(index)
          if (!annotation) {
            return
          }
          items.push({
            data: { ...comment, mode: 'top', collapse: annotation },
            time: comment.time,
            kind: 'top',
            width: this.measure(`${annotation.label} ×99`) + PILL_PADDING_PX,
            end: decision.endTime,
            always: true,
          })
          return
        }
        case 'whitelist':
        case 'normal':
          this.pushNormal(items, comment)
          return
      }
    })
    return items
  }

  private pushNormal(
    items: TimelineItem<ParsedComment>[],
    comment: ParsedComment
  ) {
    const width = this.measure(comment.text)
    if (comment.mode === 'rtl' || comment.mode === 'ltr') {
      items.push(scrolling(comment, width))
      return
    }
    const fixedMode = this.config.specialComments[comment.mode]
    if (fixedMode === 'normal') {
      items.push({
        data: comment,
        time: comment.time,
        kind: comment.mode,
        width,
      })
    } else if (fixedMode === 'scroll') {
      items.push(scrolling({ ...comment, mode: 'rtl' }, width))
    }
  }

  /** Width the layout reserves for a line of text in the configured font. */
  private measure(text: string): number {
    const { fontSize, fontFamily } = this.config.style
    if (this.measureContext === undefined) {
      this.measureContext =
        typeof document === 'undefined'
          ? null
          : document.createElement('canvas').getContext('2d')
    }
    const context = this.measureContext
    if (!context) {
      return Math.ceil(text.length * fontSize) + TEXT_SHADOW_PX
    }
    context.font = `${fontSize}px ${fontFamily}`
    return Math.ceil(context.measureText(text).width) + TEXT_SHADOW_PX
  }

  private renderNode(
    danmaku: TimelineDanmaku<ParsedComment>,
    node: HTMLElement
  ) {
    const comment = danmaku.data
    node.style.fontSize = `${this.config.style.fontSize}px`
    node.style.fontFamily = this.config.style.fontFamily
    for (const [key, value] of Object.entries(comment.style)) {
      // oxlint-disable-next-line typescript/no-explicit-any -- key is a CSS property
      node.style[key as any] = value
    }
    if (comment.collapse) {
      // Pills sit above regular top and bottom danmaku.
      node.style.zIndex = '10'
      this.syncCount(comment.collapse.headIndex, this.mediaTime())
    } else if (comment.mode === 'top' || comment.mode === 'bottom') {
      node.style.zIndex = '9'
    }

    const cleanup = this.render(node, {
      text: comment.text,
      styles: { ...comment.style },
      mode: comment.mode,
      color: comment.color,
      gradient: comment.gradient,
      collapse: comment.collapse,
    })
    if (cleanup) {
      this.cleanups.set(danmaku, cleanup)
    }
  }

  private mediaTime(): number {
    if (!this.media) {
      return 0
    }
    return this.media.currentTime - this.config.offset / 1000
  }

  private syncCount(headIndex: number, time: number) {
    const annotation = this.annotations.get(headIndex)
    const decision = this.decisions[headIndex]
    if (!annotation || decision?.kind !== 'head') {
      return
    }
    if (!this.config.collapse.pattern.liveCount) {
      annotation.store.setCount(decision.finalCount)
      return
    }
    const headBumps = this.bumpsByHead.get(headIndex)
    annotation.store.setCount(headBumps ? latestCountAt(headBumps, time) : 0)
  }

  private syncCounts = () => {
    const time = this.mediaTime()
    for (const headIndex of this.heads) {
      const decision = this.decisions[headIndex]
      const start = this.parsedComments[headIndex]?.time
      if (decision?.kind !== 'head' || start === undefined) {
        continue
      }
      if (start > time) {
        break
      }
      if (time < decision.endTime) {
        this.syncCount(headIndex, time)
      }
    }
  }

  private applyContainerStyles() {
    const container = this.timeline?.container
    if (!container) {
      return
    }
    container.setStyle('opacity', this.config.style.opacity.toString())
    container.setStyle('pointerEvents', 'none')
    container.setStyle('fontSize', `${this.config.style.fontSize}px`)
    container.setStyle('fontFamily', this.config.style.fontFamily)
  }

  private setArea = () => {
    if (!this.timeline) {
      return
    }
    this.timeline.setArea({
      y: {
        start: `${this.config.area.yStart}%`,
        end: `${this.config.area.yEnd}%`,
      },
      x: {
        start: `${this.config.area.xStart}%`,
        end: `${this.config.area.xEnd}%`,
      },
    })
    if (this.occlusionMaskUrl) {
      this.applyOcclusionMask()
    }
  }

  private applyOcclusionMask(): void {
    const container = this.timeline?.container
    if (!container) {
      return
    }
    if (!this.occlusionMaskUrl) {
      container.setStyle('maskImage', 'none')
      container.setStyle('webkitMaskImage', 'none')
      return
    }
    const image = `url("${this.occlusionMaskUrl}")`
    // The mask spans the whole video, so it is scaled and shifted to line up
    // when the danmaku area covers only part of it.
    const { size, position } = occlusionMaskPlacement(this.config.area)
    container.setStyle('maskImage', image)
    container.setStyle('webkitMaskImage', image)
    container.setStyle('maskSize', size)
    container.setStyle('webkitMaskSize', size)
    container.setStyle('maskPosition', position)
    container.setStyle('webkitMaskPosition', position)
  }

  private mergeConfig = (config?: Partial<DanmakuOptions>): DanmakuOptions => {
    if (!config) {
      return this.config
    }
    const style = { ...this.config.style, ...config.style }
    const collapse = config.collapse
      ? { ...this.config.collapse, ...config.collapse }
      : this.config.collapse
    return { ...this.config, ...config, style, collapse }
  }

  destroy(): void {
    this.media?.removeEventListener('timeupdate', this.syncCounts)
    this.media?.removeEventListener('seeked', this.syncCounts)
    this.timeline?.setClock(null)
    this.timeline?.unmount()
    this.timeline = undefined
    this.container = undefined
    this.media = undefined
    this.comments = []
    this.parsedComments = []
    this.decisions = []
    this.bumpsByHead.clear()
    this.heads = []
    this.annotations.clear()
    this.created = false
  }

  // Kept in the config so a timeline created later starts in the same state.
  show(): void {
    this.config = { ...this.config, show: true }
    this.applyVisibility()
  }

  hide(): void {
    this.config = { ...this.config, show: false }
    this.applyVisibility()
  }

  private applyVisibility(): void {
    if (this.config.show) {
      this.timeline?.show()
    } else {
      this.timeline?.hide()
    }
  }

  resize(): void {
    this.timeline?.format()
  }

  setOcclusionMaskUrl(url?: string): void {
    this.occlusionMaskUrl = url
    this.applyOcclusionMask()
  }
}
