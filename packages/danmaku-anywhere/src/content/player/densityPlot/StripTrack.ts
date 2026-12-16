import * as d3 from 'd3'
import {
  buildDensityAreaPath,
  buildDensityCrestPath,
} from '@/content/player/densityPlot/buildDensityAreaPath'
import { formatTime } from '@/content/player/densityPlot/formatTime'
import { svgEl } from '@/content/player/densityPlot/stripElements'
import type { StripWindow } from '@/content/player/densityPlot/StripView'
import type { DensityPoint } from '@/content/player/densityPlot/types'

const CURVE_TOP = 18
const CURVE_HEIGHT = 44
const RULER_Y = CURVE_TOP + CURVE_HEIGHT
const SVG_HEIGHT = RULER_Y + 20
const PLAYHEAD_TOP = CURVE_TOP - 10
const PLAYHEAD_WIDTH = 2
const MIN_PEAK = 0.12
const PEAK_EASE = 0.25
const FRAME_MS = 1000 / 60
const LABEL_INSET = 16
const EDGE_MIN_SEC = 0.5

let gradientCount = 0

export interface StripTrackText {
  before: (time: string) => string
  after: (time: string) => string
}

/**
 * The timeline of the alignment strip: the density curve shifted by the
 * offset, the time ruler, the playhead, and labels for the video outside the
 * view.
 */
export class StripTrack {
  readonly node: HTMLDivElement
  private readonly svg: SVGSVGElement
  private readonly curve: SVGPathElement
  private readonly crest: SVGPathElement
  private readonly ticks: SVGGElement
  private readonly playhead: HTMLElement
  private readonly edgeStart: HTMLElement
  private readonly edgeEnd: HTMLElement

  private data: DensityPoint[] = []
  private duration = 0
  private drawnWidth = 0
  private ticksKey = ''
  private peak = 1
  private peakAt = 0

  constructor(private readonly text: StripTrackText) {
    this.node = document.createElement('div')
    this.node.className = 'da-alignment-strip-track'
    this.svg = svgEl('svg', 'da-alignment-strip-plot')
    this.svg.setAttribute('height', String(SVG_HEIGHT))
    const gradientId = `da-alignment-strip-fill-${++gradientCount}`
    this.curve = svgEl('path', 'da-alignment-strip-curve')
    this.curve.setAttribute('fill', `url(#${gradientId})`)
    this.crest = svgEl('path', 'da-alignment-strip-crest')
    const ruler = svgEl('line', 'da-alignment-strip-ruler')
    ruler.setAttribute('x1', '0')
    ruler.setAttribute('x2', '100%')
    ruler.setAttribute('y1', String(RULER_Y))
    ruler.setAttribute('y2', String(RULER_Y))
    this.ticks = svgEl('g', 'da-alignment-strip-ticks')
    this.svg.append(
      fillGradient(gradientId),
      this.curve,
      this.crest,
      ruler,
      this.ticks
    )
    this.playhead = document.createElement('div')
    this.playhead.className = 'da-alignment-strip-playhead'
    this.playhead.style.top = `${PLAYHEAD_TOP}px`
    this.playhead.style.height = `${RULER_Y + 4 - PLAYHEAD_TOP}px`
    this.edgeStart = edge('da-alignment-strip-edge-start')
    this.edgeEnd = edge('da-alignment-strip-edge-end')
    this.node.append(this.svg, this.edgeStart, this.edgeEnd, this.playhead)
  }

  width() {
    return this.svg.clientWidth
  }

  /** Where `clientX` falls across the timeline, from 0 to 1. */
  fractionAt(clientX: number) {
    const width = this.width()
    if (width <= 0) {
      return 0.5
    }
    const left = this.svg.getBoundingClientRect().left
    return Math.max(0, Math.min(1, (clientX - left) / width))
  }

  setData(data: DensityPoint[], duration: number) {
    this.data = data
    this.duration = duration
    this.drawnWidth = 0
    this.ticksKey = ''
    this.peak = 1
    this.peakAt = 0
  }

  /**
   * Draws `view` with the curve shifted by `offsetMs`. Returns true while the
   * curve's height is still easing toward the busiest point near the view,
   * so the caller draws another frame.
   */
  render(
    view: StripWindow,
    offsetMs: number,
    currentTime: number,
    ease: boolean
  ) {
    const width = this.width()
    if (width <= 0 || this.duration <= 0 || view.span <= 0) {
      return false
    }
    if (width !== this.drawnWidth) {
      this.drawnWidth = width
      this.curve.setAttribute(
        'd',
        buildDensityAreaPath(this.data, width, CURVE_HEIGHT, this.duration)
      )
      this.crest.setAttribute(
        'd',
        buildDensityCrestPath(this.data, width, CURVE_HEIGHT, this.duration)
      )
    }
    const settling = this.settlePeak(view, offsetMs, ease)
    const { start, span } = view
    const pxPerSec = width / span
    const stretch = (pxPerSec * this.duration) / width
    const lift = 1 / this.peak
    const x = (offsetMs / 1000 - start) * pxPerSec
    const y = RULER_Y - CURVE_HEIGHT * lift
    const transform = `translate(${x},${y}) scale(${stretch},${lift})`
    this.curve.setAttribute('transform', transform)
    this.crest.setAttribute('transform', transform)
    this.placePlayhead((currentTime - start) * pxPerSec, width)
    this.drawTicks(start, span, width)
    this.showEdge('start', this.edgeStart, start, this.text.before)
    this.showEdge(
      'end',
      this.edgeEnd,
      this.duration - start - span,
      this.text.after
    )
    return settling
  }

  /**
   * The highest density near the view, so the curve fills its height when the
   * view holds only quiet stretches. The window reaches a quarter view past
   * each side so the scale changes gradually while the video plays.
   */
  private targetPeak(view: StripWindow, offsetMs: number) {
    const shift = offsetMs / 1000
    const from = view.start - view.span / 4 - shift
    const to = view.start + view.span * 1.25 - shift
    let peak = MIN_PEAK
    for (const point of this.data) {
      if (point.time >= from && point.time <= to && point.value > peak) {
        peak = point.value
      }
    }
    return Math.min(1, peak)
  }

  /** Eases by PEAK_EASE of the gap every 60th of a second, whatever the frame rate. */
  private settlePeak(view: StripWindow, offsetMs: number, ease: boolean) {
    const target = this.targetPeak(view, offsetMs)
    const gap = target - this.peak
    const now = performance.now()
    const elapsed = this.peakAt === 0 ? FRAME_MS : now - this.peakAt
    this.peakAt = now
    if (!ease || Math.abs(gap) < 0.005) {
      this.peak = target
      return false
    }
    const share = 1 - (1 - PEAK_EASE) ** Math.min(4, elapsed / FRAME_MS)
    this.peak += gap * share
    return true
  }

  private placePlayhead(x: number, width: number) {
    this.playhead.hidden = x < -1 || x > width + 1
    const clamped = Math.max(
      PLAYHEAD_WIDTH / 2,
      Math.min(width - PLAYHEAD_WIDTH / 2, x)
    )
    this.playhead.style.transform = `translateX(${clamped - PLAYHEAD_WIDTH / 2}px)`
  }

  private drawTicks(start: number, span: number, width: number) {
    const key = `${start.toFixed(3)} ${span.toFixed(3)} ${width}`
    if (key === this.ticksKey) {
      return
    }
    this.ticksKey = key
    const scale = d3
      .scaleLinear()
      .domain([start, start + span])
      .range([0, width])
    const labelled = new Set(scale.ticks(5))
    const nodes: SVGElement[] = []
    for (const time of scale.ticks(20)) {
      const x = scale(time)
      const fits = x > LABEL_INSET && x < width - LABEL_INSET
      nodes.push(...tickNodes(x, fits && labelled.has(time), formatTime(time)))
    }
    this.ticks.replaceChildren(...nodes)
  }

  /**
   * Fades the timeline into the edge on the `side` with more video beyond it,
   * and labels how much. The label keeps its last text while it fades out.
   */
  private showEdge(
    side: 'start' | 'end',
    node: HTMLElement,
    seconds: number,
    label: (time: string) => string
  ) {
    const shown = seconds >= EDGE_MIN_SEC
    this.node.classList.toggle(`da-alignment-strip-more-${side}`, shown)
    node.classList.toggle('da-alignment-strip-edge-shown', shown)
    const time = formatTime(seconds)
    if (shown && node.dataset.time !== time) {
      node.dataset.time = time
      node.textContent = label(time)
    }
  }
}

function fillGradient(id: string) {
  const defs = svgEl('defs', 'da-alignment-strip-defs')
  const gradient = svgEl('linearGradient', 'da-alignment-strip-gradient')
  gradient.id = id
  gradient.setAttribute('x1', '0')
  gradient.setAttribute('x2', '0')
  gradient.setAttribute('y1', '0')
  gradient.setAttribute('y2', '1')
  for (const [stopAt, className] of [
    ['0', 'da-alignment-strip-fill-top'],
    ['1', 'da-alignment-strip-fill-bottom'],
  ]) {
    const stop = svgEl('stop', className)
    stop.setAttribute('offset', stopAt)
    gradient.append(stop)
  }
  defs.append(gradient)
  return defs
}

function edge(className: string) {
  const node = document.createElement('span')
  node.className = `da-alignment-strip-edge ${className}`
  return node
}

function tickNodes(x: number, labelled: boolean, label: string) {
  const tick = svgEl(
    'line',
    labelled ? 'da-alignment-strip-tick-major' : 'da-alignment-strip-tick'
  )
  tick.setAttribute('x1', String(x))
  tick.setAttribute('x2', String(x))
  tick.setAttribute('y1', String(RULER_Y))
  tick.setAttribute('y2', String(RULER_Y + (labelled ? 5 : 3)))
  if (!labelled) {
    return [tick]
  }
  const text = svgEl('text', 'da-alignment-strip-time')
  text.setAttribute('x', String(x))
  text.setAttribute('y', String(SVG_HEIGHT - 3))
  text.textContent = label
  return [tick, text]
}
