import * as d3 from 'd3'
import { type ScrubDrag, scrubSpeed } from '@/common/scrub/ScrubDrag'
import {
  buildDensityAreaPath,
  buildDensityCrestPath,
} from '@/content/player/densityPlot/buildDensityAreaPath'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { watchOutsidePress } from '@/content/player/densityPlot/watchOutsidePress'

const SVG_NS = 'http://www.w3.org/2000/svg'
const ZOOMED_SPAN_SEC = 20
const MIN_SPAN_SEC = 5
const ZOOM_MS = 600
const WHEEL_IDLE_MS = 250
const WHEEL_LINE_PX = 16
const WHEEL_ZOOM_RATE = 0.002
const CURVE_TOP = 18
const CURVE_HEIGHT = 44
const RULER_Y = CURVE_TOP + CURVE_HEIGHT
const SVG_HEIGHT = RULER_Y + 20
const MIN_PEAK = 0.12
const PEAK_EASE = 0.25
const LABEL_INSET = 16
const PLAYHEAD_TOP = CURVE_TOP - 10
const PLAYHEAD_WIDTH = 2
const EDGE_MIN_SEC = 0.5
const ZOOM_STEPS_SEC = [5, 10, 20, 60, 300]
const DOUBLE_TAP_MS = 350
const KEY_STEP_MS = 100
const KEY_FAST_STEP_MS = 1000
const EDGE_GAP = 4

let gradientCount = 0

export interface AlignmentStripHost {
  getOffset: () => number
  getCurrentTime: () => number
  isPlaying: () => boolean
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  close: () => void
}

export interface AlignmentStripText {
  title: string
  done: string
  reset: string
  resetHint: string
  zoomIn: string
  zoomOut: string
  wholeVideo: string
  before: (time: string) => string
  after: (time: string) => string
  formatOffset: (offsetMs: number) => string
}

function svgEl<K extends keyof SVGElementTagNameMap>(
  tag: K,
  className: string
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag)
  el.setAttribute('class', className)
  return el
}

function formatTime(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function formatSpan(seconds: number) {
  if (seconds < 60) {
    return `${Math.round(seconds)}s`
  }
  return formatTime(seconds)
}

function textButton(className: string, testId: string, label: string) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.setAttribute('data-testid', testId)
  button.textContent = label
  return button
}

function zoomIcon(plus: boolean) {
  const svg = svgEl('svg', 'da-alignment-strip-zoom-icon')
  svg.setAttribute('viewBox', '0 0 16 16')
  svg.setAttribute('aria-hidden', 'true')
  const lens = svgEl('circle', '')
  lens.setAttribute('cx', '7')
  lens.setAttribute('cy', '7')
  lens.setAttribute('r', '4.5')
  const handle = svgEl('path', '')
  handle.setAttribute('d', 'M10.5 10.5L14 14')
  const sign = svgEl('path', '')
  sign.setAttribute('d', plus ? 'M5 7h4M7 5v4' : 'M5 7h4')
  svg.append(lens, handle, sign)
  return svg
}

function prefersMotion() {
  if (typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: no-preference)').matches
}

type Drag = { pointerId: number; startOffset: number; scrub: ScrubDrag }

type Zoom = { from: number; to: number; startedAt: number }

type WheelGesture = {
  axis: 'offset' | 'zoom'
  startOffset: number
  scrolled: number
  scrub: ScrubDrag | null
  idle: ReturnType<typeof setTimeout>
}

export class AlignmentStrip {
  private readonly node: HTMLDivElement
  private readonly value: HTMLButtonElement
  private readonly zoomLabel: HTMLButtonElement
  private readonly zoomInButton: HTMLButtonElement
  private readonly zoomOutButton: HTMLButtonElement
  private readonly resetButton: HTMLButtonElement
  private readonly svg: SVGSVGElement
  private readonly curve: SVGPathElement
  private readonly crest: SVGPathElement
  private readonly ticks: SVGGElement
  private readonly playhead: HTMLElement
  private readonly edgeStart: HTMLElement
  private readonly edgeEnd: HTMLElement

  private data: DensityPoint[] = []
  private duration = 0
  private currentTime = 0
  private span = ZOOMED_SPAN_SEC
  private anchor = 0.5
  private lastValueTap = 0
  private zoom: Zoom | null = null
  private wheel: WheelGesture | null = null
  private drawnWidth = 0
  private peak = 1
  private peakSettling = false
  private frame: number | undefined
  private drag: Drag | null = null
  private unwatch: (() => void) | null = null
  private readonly framed: FramedPreview

  constructor(
    private readonly parent: HTMLElement,
    private readonly host: AlignmentStripHost,
    private readonly text: AlignmentStripText
  ) {
    this.framed = new FramedPreview(host.getOffset, host.preview)
    const node = document.createElement('div')
    node.className = 'da-alignment-strip'
    node.setAttribute('data-testid', 'danmaku-alignment-strip')

    const head = document.createElement('div')
    head.className = 'da-alignment-strip-head'

    const zoom = document.createElement('div')
    zoom.className = 'da-alignment-strip-zoom'
    this.zoomOutButton = this.iconButton(
      'danmaku-alignment-strip-zoom-out',
      text.zoomOut,
      zoomIcon(false),
      () => this.stepZoom(1)
    )
    this.zoomLabel = textButton(
      'da-alignment-strip-zoom-label',
      'danmaku-alignment-strip-zoom',
      ''
    )
    this.zoomLabel.addEventListener('click', (event) => {
      event.stopPropagation()
      this.toggleZoom()
    })
    this.zoomInButton = this.iconButton(
      'danmaku-alignment-strip-zoom-in',
      text.zoomIn,
      zoomIcon(true),
      () => this.stepZoom(-1)
    )
    zoom.append(this.zoomOutButton, this.zoomLabel, this.zoomInButton)

    const title = document.createElement('span')
    title.className = 'da-alignment-strip-title'
    title.textContent = text.title

    const offset = document.createElement('div')
    offset.className = 'da-alignment-strip-offset'
    this.value = textButton(
      'da-alignment-strip-value',
      'danmaku-alignment-strip-value',
      ''
    )
    this.value.title = text.resetHint
    this.value.addEventListener('click', (event) => {
      event.stopPropagation()
      const now = performance.now()
      if (now - this.lastValueTap < DOUBLE_TAP_MS) {
        this.lastValueTap = 0
        this.resetOffset()
        return
      }
      this.lastValueTap = now
    })
    this.resetButton = textButton(
      'da-alignment-strip-reset',
      'danmaku-alignment-strip-reset',
      '↺'
    )
    this.resetButton.setAttribute('aria-label', text.reset)
    this.resetButton.title = text.reset
    this.resetButton.addEventListener('click', (event) => {
      event.stopPropagation()
      this.resetOffset()
    })
    offset.append(this.value, this.resetButton)

    const done = textButton(
      'da-alignment-strip-done',
      'danmaku-alignment-strip-done',
      text.done
    )
    done.addEventListener('click', (event) => {
      event.stopPropagation()
      this.close()
    })
    head.append(zoom, title, offset, done)

    const track = document.createElement('div')
    track.className = 'da-alignment-strip-track'
    this.svg = svgEl('svg', 'da-alignment-strip-plot')
    this.svg.setAttribute('height', String(SVG_HEIGHT))
    const gradientId = `da-alignment-strip-fill-${++gradientCount}`
    const defs = svgEl('defs', 'da-alignment-strip-defs')
    const gradient = svgEl('linearGradient', 'da-alignment-strip-gradient')
    gradient.id = gradientId
    gradient.setAttribute('x1', '0')
    gradient.setAttribute('x2', '0')
    gradient.setAttribute('y1', '0')
    gradient.setAttribute('y2', '1')
    for (const [offset, className] of [
      ['0', 'da-alignment-strip-fill-top'],
      ['1', 'da-alignment-strip-fill-bottom'],
    ]) {
      const stop = svgEl('stop', className)
      stop.setAttribute('offset', offset)
      gradient.append(stop)
    }
    defs.append(gradient)
    this.curve = svgEl('path', 'da-alignment-strip-curve')
    this.curve.setAttribute('fill', `url(#${gradientId})`)
    this.crest = svgEl('path', 'da-alignment-strip-crest')
    const ruler = svgEl('line', 'da-alignment-strip-ruler')
    ruler.setAttribute('x1', '0')
    ruler.setAttribute('x2', '100%')
    ruler.setAttribute('y1', String(RULER_Y))
    ruler.setAttribute('y2', String(RULER_Y))
    this.ticks = svgEl('g', 'da-alignment-strip-ticks')
    this.svg.append(defs, this.curve, this.crest, ruler, this.ticks)
    this.playhead = document.createElement('div')
    this.playhead.className = 'da-alignment-strip-playhead'
    this.playhead.style.top = `${PLAYHEAD_TOP}px`
    this.playhead.style.height = `${RULER_Y + 4 - PLAYHEAD_TOP}px`
    this.edgeStart = document.createElement('span')
    this.edgeStart.className =
      'da-alignment-strip-edge da-alignment-strip-edge-start'
    this.edgeEnd = document.createElement('span')
    this.edgeEnd.className =
      'da-alignment-strip-edge da-alignment-strip-edge-end'
    track.append(this.svg, this.edgeStart, this.edgeEnd, this.playhead)

    node.append(head, track)
    node.addEventListener('pointerdown', this.handlePointerDown)
    node.addEventListener('pointermove', this.handlePointerMove)
    node.addEventListener('pointerup', this.handlePointerUp)
    node.addEventListener('pointercancel', this.handlePointerUp)
    node.addEventListener('wheel', this.handleWheel, { passive: false })
    this.node = node
  }

  isOpen() {
    return this.unwatch !== null
  }

  /** Opens with its bottom edge `bottom` px above the bottom of the player. */
  open(
    bottom: number,
    data: DensityPoint[],
    duration: number,
    currentTime: number
  ) {
    this.close()
    this.parent.appendChild(this.node)
    const max = this.parent.clientHeight - this.node.offsetHeight - EDGE_GAP
    this.node.style.bottom = `${Math.max(EDGE_GAP, Math.min(bottom, max))}px`
    const stopOutside = watchOutsidePress(
      this.node,
      ['pointerdown'],
      (event) => event.composedPath().includes(this.node),
      () => this.close()
    )
    window.addEventListener('keydown', this.handleKey, true)
    this.unwatch = () => {
      stopOutside()
      window.removeEventListener('keydown', this.handleKey, true)
    }
    this.currentTime = currentTime
    this.anchor = 0.5
    this.span = this.zoomedSpan(duration)
    if (prefersMotion()) {
      this.span = duration
      this.zoomTo(this.zoomedSpan(duration))
    }
    this.updateData(data, duration)
    this.updateProgress(currentTime)
  }

  close() {
    if (!this.isOpen()) {
      return
    }
    this.endDrag()
    this.endWheel()
    this.stopFrames()
    this.zoom = null
    this.unwatch?.()
    this.unwatch = null
    this.node.remove()
    this.host.close()
  }

  updateData(data: DensityPoint[], duration: number) {
    this.data = data
    this.duration = duration
    this.drawnWidth = 0
    this.peak = this.targetPeak()
    this.render()
  }

  updateProgress(currentTime: number) {
    this.currentTime = currentTime
    this.render()
    if (this.isOpen() && this.host.isPlaying()) {
      this.requestFrame()
    }
  }

  render() {
    if (!this.isOpen()) {
      return
    }
    const offsetMs = this.host.getOffset()
    this.value.textContent = this.text.formatOffset(offsetMs)
    const shifted = offsetMs !== 0
    this.value.classList.toggle('da-alignment-strip-value-shifted', shifted)
    this.resetButton.classList.toggle('da-alignment-strip-reset-idle', !shifted)
    const width = this.svg.clientWidth
    if (width <= 0 || this.duration <= 0) {
      return
    }
    if (width !== this.drawnWidth) {
      this.drawnWidth = width
      const area = buildDensityAreaPath(
        this.data,
        width,
        CURVE_HEIGHT,
        this.duration
      )
      this.curve.setAttribute('d', area)
      this.crest.setAttribute(
        'd',
        buildDensityCrestPath(this.data, width, CURVE_HEIGHT, this.duration)
      )
    }
    this.settlePeak()
    const { start, span } = this.view()
    const pxPerSec = width / span
    const offsetSec = offsetMs / 1000
    const stretch = (pxPerSec * this.duration) / width
    const lift = 1 / this.peak
    const transform = `translate(${(offsetSec - start) * pxPerSec},${RULER_Y - CURVE_HEIGHT * lift}) scale(${stretch},${lift})`
    this.curve.setAttribute('transform', transform)
    this.crest.setAttribute('transform', transform)
    const rawX = (this.currentTime - start) * pxPerSec
    this.playhead.hidden = rawX < -1 || rawX > width + 1
    const playheadX = Math.max(
      PLAYHEAD_WIDTH / 2,
      Math.min(width - PLAYHEAD_WIDTH / 2, rawX)
    )
    this.playhead.style.transform = `translateX(${playheadX - PLAYHEAD_WIDTH / 2}px)`
    this.drawTimeTicks(start, start + span, pxPerSec)
    const zoomed = !this.isWhole(span)
    this.zoomLabel.textContent = zoomed
      ? formatSpan(span)
      : this.text.wholeVideo
    this.zoomOutButton.disabled = !zoomed
    this.zoomInButton.disabled = span <= this.minSpan() + 0.01
    const before = start
    const after = this.duration - start - span
    this.showEdge(this.edgeStart, before, this.text.before)
    this.showEdge(this.edgeEnd, after, this.text.after)
  }

  /** Fades an edge out, keeping its last text while it fades. */
  private showEdge(
    edge: HTMLElement,
    seconds: number,
    label: (time: string) => string
  ) {
    const shown = seconds >= EDGE_MIN_SEC
    edge.classList.toggle('da-alignment-strip-edge-shown', shown)
    if (shown) {
      edge.textContent = label(formatTime(seconds))
    }
  }

  /**
   * The playhead sits at `anchor`, a fraction of the width, unless that would
   * show time before the start or after the end of the video. A zoom around
   * the pointer can leave it outside 0 to 1, with the playhead off screen.
   */
  private view() {
    if (this.duration <= 0) {
      return { start: 0, span: 0 }
    }
    const span = Math.min(this.span, this.duration)
    const start = this.currentTime - this.anchor * span
    return {
      start: Math.max(0, Math.min(this.duration - span, start)),
      span,
    }
  }

  private minSpan() {
    return Math.min(MIN_SPAN_SEC, this.duration)
  }

  /**
   * The highest density near the view, so the curve fills its height when the
   * view holds only quiet stretches. The window reaches a quarter view past
   * each side so the scale changes gradually while the video plays.
   */
  private targetPeak() {
    if (this.duration <= 0) {
      return 1
    }
    const { start, span } = this.view()
    const shift = this.host.getOffset() / 1000
    const from = start - span / 4 - shift
    const to = start + span * 1.25 - shift
    let peak = MIN_PEAK
    for (const point of this.data) {
      if (point.time >= from && point.time <= to && point.value > peak) {
        peak = point.value
      }
    }
    return Math.min(1, peak)
  }

  private settlePeak() {
    const target = this.targetPeak()
    const gap = target - this.peak
    if (Math.abs(gap) < 0.005 || !prefersMotion()) {
      this.peak = target
      this.peakSettling = false
      return
    }
    this.peak += gap * PEAK_EASE
    this.peakSettling = true
    this.requestFrame()
  }

  private zoomedSpan(duration: number) {
    return Math.min(ZOOMED_SPAN_SEC, duration)
  }

  private isWhole(span: number) {
    return span >= this.duration - 0.5
  }

  private toggleZoom() {
    const target = this.isWhole(this.view().span)
      ? this.zoomedSpan(this.duration)
      : this.duration
    this.animateZoom(target)
  }

  /** Steps to the next preset span: 1 zooms out, -1 zooms in. */
  private stepZoom(direction: 1 | -1) {
    const span = this.view().span
    const steps = [
      ...ZOOM_STEPS_SEC.filter((step) => step < this.duration),
      this.duration,
    ]
    const next =
      direction === 1
        ? steps.find((step) => step > span + 0.5)
        : steps.findLast((step) => step < span - 0.5)
    if (next !== undefined) {
      this.animateZoom(next)
    }
  }

  private animateZoom(span: number) {
    this.anchor = 0.5
    if (!prefersMotion()) {
      this.zoom = null
      this.span = span
      this.render()
      return
    }
    this.span = this.view().span
    this.zoomTo(span)
  }

  private zoomTo(span: number) {
    this.zoom = { from: this.span, to: span, startedAt: performance.now() }
    this.requestFrame()
  }

  private requestFrame() {
    this.frame ??= requestAnimationFrame(this.tick)
  }

  private stopFrames() {
    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame)
      this.frame = undefined
    }
  }

  private tick = () => {
    this.frame = undefined
    if (!this.isOpen()) {
      return
    }
    const zoom = this.zoom
    if (zoom) {
      const progress = Math.min(
        1,
        (performance.now() - zoom.startedAt) / ZOOM_MS
      )
      const eased = 1 - (1 - progress) ** 3
      this.span = Math.exp(
        Math.log(zoom.from) + (Math.log(zoom.to) - Math.log(zoom.from)) * eased
      )
      if (progress === 1) {
        this.zoom = null
      }
    }
    const playing = this.host.isPlaying()
    if (playing) {
      this.currentTime = this.host.getCurrentTime()
      if (this.anchor < 0 || this.anchor > 1) {
        this.anchor = 0.5
      }
    }
    this.render()
    if (playing || this.zoom || this.peakSettling) {
      this.requestFrame()
    }
  }

  private drawTimeTicks(start: number, end: number, pxPerSec: number) {
    const scale = d3.scaleLinear().domain([start, end])
    const labelled = new Set(scale.ticks(5))
    const nodes: SVGElement[] = []
    const width = (end - start) * pxPerSec
    for (const time of scale.ticks(20)) {
      const x = (time - start) * pxPerSec
      const fits = x > LABEL_INSET && x < width - LABEL_INSET
      nodes.push(
        ...this.markNodes(x, fits && labelled.has(time), formatTime(time))
      )
    }
    this.ticks.replaceChildren(...nodes)
  }

  private markNodes(x: number, labelled: boolean, label: string) {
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

  private handlePointerDown = (event: PointerEvent) => {
    event.stopPropagation()
    if (event.button !== 0 || this.drag) {
      return
    }
    if (event.target instanceof Element && event.target.closest('button')) {
      return
    }
    event.preventDefault()
    this.node.setPointerCapture(event.pointerId)
    this.drag = {
      pointerId: event.pointerId,
      startOffset: this.host.getOffset(),
      scrub: startOffsetScrub(event.clientX, this.host.getOffset(), () => ({
        width: this.svg.clientWidth,
        duration: this.view().span,
      })),
    }
    this.node.classList.add('da-alignment-strip-dragging')
  }

  private handlePointerMove = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) {
      return
    }
    this.framed.set(drag.scrub.move(event.clientX, scrubSpeed(event)))
  }

  private handlePointerUp = (event: PointerEvent) => {
    if (this.drag?.pointerId !== event.pointerId) {
      return
    }
    this.endDrag()
  }

  private endDrag() {
    const drag = this.drag
    if (!drag) {
      return
    }
    this.framed.flush()
    this.drag = null
    this.node.classList.remove('da-alignment-strip-dragging')
    if (this.node.hasPointerCapture(drag.pointerId)) {
      this.node.releasePointerCapture(drag.pointerId)
    }
    const offset = this.host.getOffset()
    if (offset !== drag.startOffset) {
      this.host.commit(offset)
    }
  }

  /**
   * A trackpad swipe or a scroll wheel arrives as a stream of wheel events
   * with no end event, so a gesture ends after a short pause. Its axis is
   * fixed by its first event, so a slightly diagonal swipe does not flip
   * between shifting and zooming.
   */
  private handleWheel = (event: WheelEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (this.drag) {
      return
    }
    const unit =
      event.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? 1 : WHEEL_LINE_PX
    let dx = event.deltaX * unit
    let dy = event.deltaY * unit
    if (event.shiftKey && dx === 0) {
      dx = dy
      dy = 0
    }
    const wheel = this.beginWheel(
      Math.abs(dx) > Math.abs(dy) && !event.ctrlKey ? 'offset' : 'zoom'
    )
    if (wheel.axis === 'zoom') {
      this.zoomBy(dy, event.clientX)
      return
    }
    wheel.scrolled -= dx
    if (wheel.scrub) {
      this.framed.set(wheel.scrub.move(wheel.scrolled, 'normal'))
    }
  }

  private beginWheel(axis: WheelGesture['axis']) {
    const current = this.wheel
    if (current) {
      clearTimeout(current.idle)
      current.idle = setTimeout(() => this.endWheel(), WHEEL_IDLE_MS)
      return current
    }
    const startOffset = this.host.getOffset()
    let scrub: ScrubDrag | null = null
    if (axis === 'offset') {
      scrub = startOffsetScrub(0, startOffset, () => ({
        width: this.svg.clientWidth,
        duration: this.view().span,
      }))
    }
    const wheel: WheelGesture = {
      axis,
      startOffset,
      scrolled: 0,
      scrub,
      idle: setTimeout(() => this.endWheel(), WHEEL_IDLE_MS),
    }
    this.wheel = wheel
    return wheel
  }

  private endWheel() {
    const wheel = this.wheel
    if (!wheel) {
      return
    }
    clearTimeout(wheel.idle)
    this.wheel = null
    if (wheel.axis === 'zoom') {
      return
    }
    this.framed.flush()
    const offset = this.host.getOffset()
    if (offset !== wheel.startOffset) {
      this.host.commit(offset)
    }
  }

  /** Keeps the moment under the pointer in place while the span changes. */
  private zoomBy(deltaY: number, clientX: number) {
    this.zoom = null
    const { start, span } = this.view()
    const width = this.svg.clientWidth
    if (width <= 0 || span <= 0) {
      return
    }
    const rect = this.svg.getBoundingClientRect()
    const at = Math.max(0, Math.min(1, (clientX - rect.left) / width))
    const pinned = start + at * span
    const next = Math.max(
      this.minSpan(),
      Math.min(this.duration, span * Math.exp(deltaY * WHEEL_ZOOM_RATE))
    )
    const nextStart = pinned - at * next
    this.span = next
    this.anchor = (this.currentTime - nextStart) / next
    this.render()
  }

  private iconButton(
    testId: string,
    label: string,
    icon: SVGSVGElement,
    onClick: () => void
  ) {
    const button = textButton('da-alignment-strip-icon', testId, '')
    button.setAttribute('aria-label', label)
    button.title = label
    button.append(icon)
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      onClick()
    })
    return button
  }

  private resetOffset() {
    this.nudge(-this.host.getOffset())
  }

  private nudge(deltaMs: number) {
    if (this.drag || this.wheel || deltaMs === 0) {
      return
    }
    const offset = this.host.getOffset() + deltaMs
    this.host.preview(offset)
    this.host.commit(offset)
  }

  private handleKey = (event: KeyboardEvent) => {
    const step = event.shiftKey ? KEY_FAST_STEP_MS : KEY_STEP_MS
    if (event.key === 'Escape') {
      this.close()
    } else if (event.key === 'ArrowLeft') {
      this.nudge(-step)
    } else if (event.key === 'ArrowRight') {
      this.nudge(step)
    } else {
      return
    }
    event.preventDefault()
    event.stopPropagation()
  }
}
