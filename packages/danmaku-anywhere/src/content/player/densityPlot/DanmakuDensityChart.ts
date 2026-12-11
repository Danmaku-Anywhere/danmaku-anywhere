import * as d3 from 'd3'
import { animate, type AnimationPlaybackControls } from 'motion'
import { buildDensityAreaPath } from '@/content/player/densityPlot/buildDensityAreaPath'
import type { DensityPoint } from '@/content/player/densityPlot/types'

export interface DanmakuDensityChartOptions {
  height?: number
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
    colors: { unplayed: string; played: string }
    opacity: number
  }

  private svg: Selection<SVGSVGElement> | null = null
  private pathUnplayed: Selection<SVGPathElement> | null = null
  private pathPlayed: Selection<SVGPathElement> | null = null
  private clipRect: Selection<SVGRectElement> | null = null
  private pathGhost: Selection<SVGPathElement> | null = null
  private playhead: Selection<SVGLineElement> | null = null
  private playheadLabel: HTMLDivElement | null = null
  private offsetSpring: AnimationPlaybackControls | null = null

  private data: DensityPoint[] = []
  private duration = 0
  private lastCurrentTime = 0
  private offsetSec = 0

  private readonly boundResize: () => void

  constructor(wrapper: HTMLElement, options: DanmakuDensityChartOptions = {}) {
    this.wrapper = wrapper
    this.options = {
      height: options.height ?? 28,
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
      .attr('height', this.options.height)
      .attr('opacity', this.options.opacity)

    const clipRect = svg
      .append('defs')
      .append('clipPath')
      .attr('id', this.clipId)
      .append('rect')
      .attr('x', 0)
      .attr('y', 0)
      .attr('width', 0)
      .attr('height', this.options.height)

    const pathGhost = svg.append('path').classed('da-density-ghost', true)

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

    const playheadLabel = document.createElement('div')
    playheadLabel.className = 'da-density-playhead-label'
    this.wrapper.appendChild(playheadLabel)

    this.svg = svg
    this.playheadLabel = playheadLabel
    this.pathGhost = pathGhost
    this.pathUnplayed = pathUnplayed
    this.pathPlayed = pathPlayed
    this.clipRect = clipRect
    this.playhead = playhead

    window.addEventListener('resize', this.boundResize)
  }

  teardown() {
    window.removeEventListener('resize', this.boundResize)
    this.offsetSpring?.stop()
    this.offsetSpring = null
    this.svg?.remove()
    this.playheadLabel?.remove()
    this.playheadLabel = null
    this.svg = null
    this.pathGhost = null
    this.pathUnplayed = null
    this.pathPlayed = null
    this.clipRect = null
    this.playhead = null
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
    if (this.playheadLabel) {
      const half = this.playheadLabel.offsetWidth / 2 + 4
      const left = Math.min(Math.max(x, half), this.width() - half)
      this.playheadLabel.style.left = `${left}px`
      this.playheadLabel.style.bottom = `${this.options.height + 8}px`
    }
  }

  /**
   * `spring` eases the curve into place, for jumps the pointer did not make
   * itself, such as a burst snapping onto the playhead.
   */
  setOffset(offsetSec: number, spring = false) {
    this.offsetSpring?.stop()
    this.offsetSpring = null
    if (!spring || !this.svg) {
      this.offsetSec = offsetSec
      this.applyOffset()
      return
    }
    this.offsetSpring = animate(this.offsetSec, offsetSec, {
      type: 'spring',
      stiffness: 700,
      damping: 32,
      onUpdate: (value) => {
        this.offsetSec = value
        this.applyOffset()
      },
    })
  }

  /** Names the playhead; null hides the name. */
  setPlayheadLabel(text: string | null, snapped: boolean) {
    const label = this.playheadLabel
    if (!label) {
      return
    }
    if (text) {
      label.textContent = text
    }
    label.classList.toggle('da-density-playhead-label-visible', !!text)
    label.classList.toggle('da-density-playhead-label-snapped', snapped)
    this.updateProgress(this.lastCurrentTime)
  }

  /**
   * Raised: the chip is hovered, dragged or pinned, so the curve brightens
   * and shows the playhead to make the link between the two visible.
   */
  setRaised(raised: boolean) {
    this.svg?.classed('da-density-chart-raised', raised)
  }

  setSnapped(snapped: boolean) {
    this.svg?.classed('da-density-chart-snapped', snapped)
  }

  wiggle() {
    const node = this.node
    if (!node) {
      return
    }
    node.classList.remove('da-density-chart-wiggle')
    void node.getBoundingClientRect()
    node.classList.add('da-density-chart-wiggle')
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
    const height = this.options.height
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
    this.pathGhost?.attr('d', d)

    this.applyOffset()
    this.updateProgress(this.lastCurrentTime)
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
    this.svg?.classed('da-density-chart-shifted', this.offsetSec !== 0)
  }
}
