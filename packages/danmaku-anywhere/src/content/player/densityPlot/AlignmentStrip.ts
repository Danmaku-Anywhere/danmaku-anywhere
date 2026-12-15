import * as d3 from 'd3'
import { type ScrubDrag, scrubSpeed } from '@/common/scrub/ScrubDrag'
import { buildDensityAreaPath } from '@/content/player/densityPlot/buildDensityAreaPath'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'
import { stripWindow } from '@/content/player/densityPlot/stripWindow'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { watchOutsidePress } from '@/content/player/densityPlot/watchOutsidePress'

const SVG_NS = 'http://www.w3.org/2000/svg'
const ZOOMED_SPAN_SEC = 20
const MIN_SPAN_SEC = 5
const ZOOM_MS = 600
const WHEEL_IDLE_MS = 250
const WHEEL_LINE_PX = 16
const WHEEL_ZOOM_RATE = 0.002
const CURVE_HEIGHT = 40
const RULER_Y = 46
const SVG_HEIGHT = 66
const NUDGE_MS = 500
const KEY_STEP_MS = 100
const KEY_FAST_STEP_MS = 1000
const EDGE_GAP = 4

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
  earlier: string
  later: string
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
  private readonly value: HTMLElement
  private readonly zoomButton: HTMLButtonElement
  private readonly svg: SVGSVGElement
  private readonly curve: SVGPathElement
  private readonly ticks: SVGGElement
  private readonly playhead: SVGLineElement
  private readonly edgeStart: HTMLElement
  private readonly edgeEnd: HTMLElement

  private data: DensityPoint[] = []
  private duration = 0
  private currentTime = 0
  private span = ZOOMED_SPAN_SEC
  private zoom: Zoom | null = null
  private wheel: WheelGesture | null = null
  private drawnWidth = 0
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
    this.zoomButton = textButton(
      'da-alignment-strip-zoom',
      'danmaku-alignment-strip-zoom',
      ''
    )
    this.zoomButton.addEventListener('click', (event) => {
      event.stopPropagation()
      this.toggleZoom()
    })
    const title = document.createElement('span')
    title.className = 'da-alignment-strip-title'
    title.textContent = text.title
    const reset = textButton(
      'da-alignment-strip-nudge',
      'danmaku-alignment-strip-reset',
      text.reset
    )
    reset.addEventListener('click', (event) => {
      event.stopPropagation()
      this.nudge(-this.host.getOffset())
    })
    this.value = document.createElement('b')
    this.value.setAttribute('data-testid', 'danmaku-alignment-strip-value')
    const earlier = this.nudgeButton(
      'danmaku-alignment-strip-earlier',
      `-${NUDGE_MS / 1000}s`,
      text.earlier,
      -NUDGE_MS
    )
    const later = this.nudgeButton(
      'danmaku-alignment-strip-later',
      `+${NUDGE_MS / 1000}s`,
      text.later,
      NUDGE_MS
    )
    const done = textButton(
      'da-alignment-strip-done',
      'danmaku-alignment-strip-done',
      text.done
    )
    done.addEventListener('click', (event) => {
      event.stopPropagation()
      this.close()
    })
    head.append(this.zoomButton, title, reset, earlier, this.value, later, done)

    const track = document.createElement('div')
    track.className = 'da-alignment-strip-track'
    this.svg = svgEl('svg', 'da-alignment-strip-plot')
    this.svg.setAttribute('height', String(SVG_HEIGHT))
    this.curve = svgEl('path', 'da-alignment-strip-curve')
    const ruler = svgEl('line', 'da-alignment-strip-ruler')
    ruler.setAttribute('x1', '0')
    ruler.setAttribute('x2', '100%')
    ruler.setAttribute('y1', String(RULER_Y))
    ruler.setAttribute('y2', String(RULER_Y))
    this.ticks = svgEl('g', 'da-alignment-strip-ticks')
    this.playhead = svgEl('line', 'da-alignment-strip-playhead')
    this.playhead.setAttribute('y1', '0')
    this.playhead.setAttribute('y2', String(SVG_HEIGHT))
    this.svg.append(this.curve, ruler, this.ticks, this.playhead)
    this.edgeStart = document.createElement('span')
    this.edgeStart.className =
      'da-alignment-strip-edge da-alignment-strip-edge-start'
    this.edgeEnd = document.createElement('span')
    this.edgeEnd.className =
      'da-alignment-strip-edge da-alignment-strip-edge-end'
    track.append(this.svg, this.edgeStart, this.edgeEnd)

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
    const width = this.svg.clientWidth
    if (width <= 0 || this.duration <= 0) {
      return
    }
    if (width !== this.drawnWidth) {
      this.drawnWidth = width
      this.curve.setAttribute(
        'd',
        buildDensityAreaPath(this.data, width, CURVE_HEIGHT, this.duration)
      )
    }
    const { start, span } = this.view()
    const pxPerSec = width / span
    const offsetSec = offsetMs / 1000
    const stretch = (pxPerSec * this.duration) / width
    this.curve.setAttribute(
      'transform',
      `translate(${(offsetSec - start) * pxPerSec},0) scale(${stretch},1)`
    )
    const playheadX = (this.currentTime - start) * pxPerSec
    this.playhead.setAttribute('x1', String(playheadX))
    this.playhead.setAttribute('x2', String(playheadX))
    this.drawTimeTicks(start, start + span, pxPerSec)
    const zoomed = !this.isWhole(span)
    this.zoomButton.textContent = zoomed
      ? formatSpan(span)
      : this.text.wholeVideo
    this.setEdgesVisible(zoomed)
    if (zoomed) {
      this.edgeStart.textContent = this.text.before(formatTime(start))
      this.edgeEnd.textContent = this.text.after(
        formatTime(this.duration - start - span)
      )
    }
  }

  private view() {
    const { start, end } = stripWindow(
      this.currentTime,
      this.duration,
      this.span
    )
    return { start, span: end - start }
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
    if (!prefersMotion()) {
      this.span = target
      this.render()
      return
    }
    this.zoomTo(target)
  }

  private zoomTo(span: number) {
    this.zoom = { from: this.span, to: span, startedAt: performance.now() }
    this.requestFrame()
  }

  private setEdgesVisible(visible: boolean) {
    this.edgeStart.hidden = !visible
    this.edgeEnd.hidden = !visible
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
    }
    this.render()
    if (playing || this.zoom) {
      this.requestFrame()
    }
  }

  private drawTimeTicks(start: number, end: number, pxPerSec: number) {
    const scale = d3.scaleLinear().domain([start, end])
    const labelled = new Set(scale.ticks(5))
    const nodes: SVGElement[] = []
    for (const time of scale.ticks(20)) {
      const x = (time - start) * pxPerSec
      nodes.push(...this.markNodes(x, labelled.has(time), formatTime(time)))
    }
    this.ticks.replaceChildren(...nodes)
  }

  private markNodes(x: number, labelled: boolean, label: string) {
    const tick = svgEl('line', 'da-alignment-strip-ruler')
    tick.setAttribute('x1', String(x))
    tick.setAttribute('x2', String(x))
    tick.setAttribute('y1', String(RULER_Y))
    tick.setAttribute('y2', String(RULER_Y + (labelled ? 7 : 4)))
    if (!labelled) {
      return [tick]
    }
    const text = svgEl('text', 'da-alignment-strip-time')
    text.setAttribute('x', String(x + 2))
    text.setAttribute('y', String(SVG_HEIGHT - 2))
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
      this.zoomBy(dy)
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

  private zoomBy(deltaY: number) {
    this.zoom = null
    const min = Math.min(MIN_SPAN_SEC, this.duration)
    const span = this.view().span * Math.exp(deltaY * WHEEL_ZOOM_RATE)
    this.span = Math.max(min, Math.min(this.duration, span))
    this.render()
  }

  private nudgeButton(
    testId: string,
    label: string,
    description: string,
    deltaMs: number
  ) {
    const button = textButton('da-alignment-strip-nudge', testId, label)
    button.setAttribute('aria-label', description)
    button.title = description
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      this.nudge(deltaMs)
    })
    return button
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
