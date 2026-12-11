import * as d3 from 'd3'
import { buildDensityAreaPath } from '@/content/player/densityPlot/buildDensityAreaPath'
import type { DensityPoint } from '@/content/player/densityPlot/types'

export interface DanmakuDensityChartOptions {
  height?: number
  adjustHeight?: number
  colors?: {
    unplayed?: string
    played?: string
  }
  opacity?: number
}

type Selection<T extends d3.BaseType> = d3.Selection<
  T,
  unknown,
  null,
  undefined
>

export class DanmakuDensityChart {
  private readonly wrapper: HTMLElement
  private readonly clipId = `danmaku-density-clip-${Math.random().toString(36).slice(2)}`

  private options: {
    height: number
    adjustHeight: number
    colors: { unplayed: string; played: string }
    opacity: number
  }

  private svg: Selection<SVGSVGElement> | null = null
  private pathUnplayed: Selection<SVGPathElement> | null = null
  private pathPlayed: Selection<SVGPathElement> | null = null
  private clipRect: Selection<SVGRectElement> | null = null
  private playhead: Selection<SVGLineElement> | null = null
  private label: HTMLDivElement | null = null

  private data: DensityPoint[] = []
  private duration = 0
  private lastCurrentTime = 0
  private offsetSec = 0
  private adjusting = false

  private readonly boundResize: () => void

  constructor(wrapper: HTMLElement, options: DanmakuDensityChartOptions = {}) {
    this.wrapper = wrapper
    this.options = {
      height: options.height ?? 28,
      adjustHeight: options.adjustHeight ?? 48,
      colors: {
        unplayed: options.colors?.unplayed ?? 'rgba(255,255,255,0.25)',
        played: options.colors?.played ?? 'rgba(255,255,255,0.6)',
      },
      opacity: options.opacity ?? 1,
    }
    this.boundResize = this.redraw.bind(this)
  }

  get node(): SVGSVGElement | null {
    return this.svg?.node() ?? null
  }

  setup() {
    if (this.svg) {
      return
    }

    const svg = d3
      .select(this.wrapper)
      .append('svg')
      .classed('da-density-chart', true)
      .attr('width', '100%')
      .attr('height', this.currentHeight())
      .attr('opacity', this.options.opacity)

    const clipRect = svg
      .append('defs')
      .append('clipPath')
      .attr('id', this.clipId)
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', 0)
      .attr('height', this.currentHeight())

    const pathUnplayed = svg
      .append('g')
      .append('path')
      .attr('fill', this.options.colors.unplayed)

    // The clip sits on an untransformed group so it stays on the video
    // timeline while the path inside slides with the offset.
    const pathPlayed = svg
      .append('g')
      .attr('clip-path', `url(#${this.clipId})`)
      .append('path')
      .attr('fill', this.options.colors.played)

    const playhead = svg
      .append('line')
      .classed('da-density-playhead', true)
      .attr('y1', 0)

    const label = document.createElement('div')
    label.className = 'da-density-offset-label'
    this.wrapper.appendChild(label)

    this.svg = svg
    this.pathUnplayed = pathUnplayed
    this.pathPlayed = pathPlayed
    this.clipRect = clipRect
    this.playhead = playhead
    this.label = label

    this.applyAdjusting()
    window.addEventListener('resize', this.boundResize)
  }

  teardown() {
    window.removeEventListener('resize', this.boundResize)
    this.svg?.remove()
    this.label?.remove()
    this.svg = null
    this.pathUnplayed = null
    this.pathPlayed = null
    this.clipRect = null
    this.playhead = null
    this.label = null
  }

  updateData(data: DensityPoint[], duration: number) {
    this.data = data
    this.duration = duration
    this.redraw()
  }

  updateProgress(currentTime: number) {
    this.lastCurrentTime = currentTime
    if (!this.svg || !this.clipRect || !this.hasDuration()) {
      return
    }
    const x = this.timeToX(currentTime)
    this.clipRect.attr('width', Math.round(x))
    this.playhead?.attr('x1', x).attr('x2', x)
    this.positionLabel(x)
  }

  setOffset(offsetSec: number) {
    this.offsetSec = offsetSec
    this.applyOffset()
  }

  setAdjusting(adjusting: boolean) {
    this.adjusting = adjusting
    this.applyAdjusting()
    this.redraw()
  }

  setLabel(text: string) {
    if (!this.label) {
      return
    }
    this.label.textContent = text
    this.updateProgress(this.lastCurrentTime)
  }

  setDragging(dragging: boolean) {
    this.svg?.classed('da-density-chart-dragging', dragging)
  }

  show() {
    this.svg?.classed('da-density-chart-visible', true)
  }

  hide() {
    this.svg?.classed('da-density-chart-visible', false)
  }

  width(): number {
    return this.node?.clientWidth || this.wrapper.clientWidth
  }

  redraw() {
    if (!this.svg) {
      return
    }
    const height = this.currentHeight()
    this.svg.attr('height', height)
    this.clipRect?.attr('height', height)
    this.playhead?.attr('y2', height)

    if (!this.pathUnplayed || !this.pathPlayed) {
      return
    }

    const d = buildDensityAreaPath(
      this.data,
      this.width(),
      height,
      this.duration
    )
    this.pathUnplayed.attr('d', d)
    this.pathPlayed.attr('d', d)

    this.applyOffset()
    this.updateProgress(this.lastCurrentTime)
  }

  private currentHeight() {
    return this.adjusting ? this.options.adjustHeight : this.options.height
  }

  private hasDuration() {
    return Number.isFinite(this.duration) && this.duration > 0
  }

  private timeToX(time: number) {
    const ratio = Math.min(1, Math.max(0, time / this.duration))
    return this.width() * ratio
  }

  private applyOffset() {
    if (!this.hasDuration()) {
      return
    }
    const px = (this.offsetSec / this.duration) * this.width()
    const transform = `translate(${px},0)`
    this.pathUnplayed?.attr('transform', transform)
    this.pathPlayed?.attr('transform', transform)
  }

  private applyAdjusting() {
    this.svg?.classed('da-density-chart-adjusting', this.adjusting)
    this.label?.classList.toggle(
      'da-density-offset-label-visible',
      this.adjusting
    )
  }

  private positionLabel(x: number) {
    if (!this.label) {
      return
    }
    const half = this.label.offsetWidth / 2 + 8
    const left = Math.min(Math.max(x, half), this.width() - half)
    this.label.style.bottom = `${this.options.adjustHeight + 8}px`
    this.label.style.left = `${left}px`
  }
}
