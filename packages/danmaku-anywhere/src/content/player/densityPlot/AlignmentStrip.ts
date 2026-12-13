import * as d3 from 'd3'
import { type ScrubDrag, scrubSpeed } from '@/common/scrub/ScrubDrag'
import { buildDensityAreaPath } from '@/content/player/densityPlot/buildDensityAreaPath'
import { densityPeaks } from '@/content/player/densityPlot/densityPeaks'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'
import { stripWindow } from '@/content/player/densityPlot/stripWindow'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { watchOutsidePress } from '@/content/player/densityPlot/watchOutsidePress'

const SVG_NS = 'http://www.w3.org/2000/svg'
const SPAN_SEC = 60
const CURVE_HEIGHT = 44
const RULER_Y = 50
const SVG_HEIGHT = 72
const PEAK_RADIUS_SEC = 4
const PEAK_MIN_VALUE = 0.35
const EDGE_GAP = 4

export interface AlignmentStripHost {
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  /** The danmaku on screen follow the previews from here until `endDrag`. */
  beginDrag: () => void
  endDrag: (offsetMs: number) => void
  close: () => void
}

export interface AlignmentStripText {
  title: string
  done: string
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

type Drag = { pointerId: number; startOffset: number; scrub: ScrubDrag }

export class AlignmentStrip {
  private readonly node: HTMLDivElement
  private readonly value: HTMLElement
  private readonly svg: SVGSVGElement
  private readonly shifted: SVGGElement
  private readonly curve: SVGPathElement
  private readonly links: SVGPathElement
  private readonly ghost: SVGPathElement
  private readonly ticks: SVGGElement
  private readonly playhead: SVGLineElement

  private data: DensityPoint[] = []
  private duration = 0
  private currentTime = 0
  private drawnWidth = 0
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
    const title = document.createElement('span')
    title.textContent = text.title
    this.value = document.createElement('b')
    this.value.setAttribute('data-testid', 'danmaku-alignment-strip-value')
    const done = document.createElement('button')
    done.type = 'button'
    done.className = 'da-alignment-strip-done'
    done.setAttribute('data-testid', 'danmaku-alignment-strip-done')
    done.textContent = text.done
    done.addEventListener('click', (event) => {
      event.stopPropagation()
      this.close()
    })
    head.append(title, this.value, done)

    this.svg = svgEl('svg', 'da-alignment-strip-plot')
    this.svg.setAttribute('height', String(SVG_HEIGHT))
    this.ghost = svgEl('path', 'da-alignment-strip-ghost')
    this.shifted = svgEl('g', 'da-alignment-strip-shifted')
    this.curve = svgEl('path', 'da-alignment-strip-curve')
    this.links = svgEl('path', 'da-alignment-strip-links')
    this.shifted.append(this.curve, this.links)
    const ruler = svgEl('line', 'da-alignment-strip-ruler')
    ruler.setAttribute('x1', '0')
    ruler.setAttribute('x2', '100%')
    ruler.setAttribute('y1', String(RULER_Y))
    ruler.setAttribute('y2', String(RULER_Y))
    this.ticks = svgEl('g', 'da-alignment-strip-ticks')
    this.playhead = svgEl('line', 'da-alignment-strip-playhead')
    this.playhead.setAttribute('y1', '0')
    this.playhead.setAttribute('y2', String(SVG_HEIGHT))
    this.svg.append(this.ghost, this.shifted, ruler, this.ticks, this.playhead)

    node.append(head, this.svg)
    node.addEventListener('pointerdown', this.handlePointerDown)
    node.addEventListener('pointermove', this.handlePointerMove)
    node.addEventListener('pointerup', this.handlePointerUp)
    node.addEventListener('pointercancel', this.handlePointerUp)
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
    this.updateData(data, duration)
  }

  close() {
    if (!this.isOpen()) {
      return
    }
    this.endDrag()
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
  }

  render() {
    if (!this.isOpen()) {
      return
    }
    const offsetMs = this.host.getOffset()
    this.value.textContent = this.text.formatOffset(offsetMs)
    const width = this.svg.clientWidth
    const { start, end } = stripWindow(
      this.currentTime,
      this.duration,
      SPAN_SEC
    )
    if (width <= 0 || end <= start) {
      return
    }
    const pxPerSec = width / (end - start)
    if (width !== this.drawnWidth) {
      this.drawnWidth = width
      this.drawCurve(pxPerSec)
    }
    const originX = -start * pxPerSec
    this.ghost.setAttribute('transform', `translate(${originX},0)`)
    this.ghost.style.display = offsetMs === 0 ? 'none' : ''
    this.shifted.setAttribute(
      'transform',
      `translate(${originX + (offsetMs / 1000) * pxPerSec},0)`
    )
    const playheadX = (this.currentTime - start) * pxPerSec
    this.playhead.setAttribute('x1', String(playheadX))
    this.playhead.setAttribute('x2', String(playheadX))
    this.drawTicks(start, end, pxPerSec)
  }

  private drawCurve(pxPerSec: number) {
    const fullWidth = this.duration * pxPerSec
    const d = buildDensityAreaPath(
      this.data,
      fullWidth,
      CURVE_HEIGHT,
      this.duration
    )
    this.curve.setAttribute('d', d)
    this.ghost.setAttribute('d', d)
    const byTime = new Map(this.data.map((p) => [p.time, p.value]))
    const links = densityPeaks(this.data, PEAK_RADIUS_SEC, PEAK_MIN_VALUE)
      .map((time) => {
        const x = time * pxPerSec
        const top = CURVE_HEIGHT * (1 - (byTime.get(time) ?? 0))
        return `M${x},${top}V${RULER_Y}`
      })
      .join('')
    this.links.setAttribute('d', links)
  }

  private drawTicks(start: number, end: number, pxPerSec: number) {
    const scale = d3.scaleLinear().domain([start, end])
    const labelled = new Set(scale.ticks(5))
    const nodes: SVGElement[] = []
    for (const time of scale.ticks(20)) {
      const x = (time - start) * pxPerSec
      const tick = svgEl('line', 'da-alignment-strip-ruler')
      tick.setAttribute('x1', String(x))
      tick.setAttribute('x2', String(x))
      tick.setAttribute('y1', String(RULER_Y))
      tick.setAttribute('y2', String(RULER_Y + (labelled.has(time) ? 7 : 4)))
      nodes.push(tick)
      if (labelled.has(time)) {
        const label = svgEl('text', 'da-alignment-strip-time')
        label.setAttribute('x', String(x + 2))
        label.setAttribute('y', String(SVG_HEIGHT - 2))
        label.textContent = formatTime(time)
        nodes.push(label)
      }
    }
    this.ticks.replaceChildren(...nodes)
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
    this.host.beginDrag()
    this.drag = {
      pointerId: event.pointerId,
      startOffset: this.host.getOffset(),
      scrub: startOffsetScrub(event.clientX, this.host.getOffset(), () => {
        const { start, end } = stripWindow(
          this.currentTime,
          this.duration,
          SPAN_SEC
        )
        return { width: this.svg.clientWidth, duration: end - start }
      }),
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
    this.host.endDrag(offset)
    if (offset !== drag.startOffset) {
      this.host.commit(offset)
    }
  }

  private handleKey = (event: KeyboardEvent) => {
    if (event.key !== 'Escape') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    this.close()
  }
}
