import { scrubSpeed } from '@/common/scrub/ScrubDrag'
import { isTypingInto } from '@/common/utils/isTypingInto'
import { formatSpan } from '@/content/player/densityPlot/formatTime'
import {
  applyOffset,
  OffsetGesture,
  OffsetScrub,
  type OffsetTarget,
} from '@/content/player/densityPlot/OffsetGesture'
import {
  resetIcon,
  textButton,
  zoomIcon,
} from '@/content/player/densityPlot/stripElements'
import {
  StripTrack,
  type StripTrackText,
} from '@/content/player/densityPlot/StripTrack'
import { StripView } from '@/content/player/densityPlot/StripView'
import type { DensityPoint } from '@/content/player/densityPlot/types'
import { watchOutsidePress } from '@/content/player/densityPlot/watchOutsidePress'

const WHEEL_IDLE_MS = 250
const WHEEL_LINE_PX = 16
const WHEEL_ZOOM_RATE = 0.002
const DOUBLE_TAP_MS = 350
const KEY_IDLE_MS = 500
const KEY_STEP_MS = 100
const KEY_FAST_STEP_MS = 1000
const EDGE_GAP = 4

export interface AlignmentStripHost extends OffsetTarget {
  getCurrentTime: () => number
  isPlaying: () => boolean
  close: () => void
}

export interface AlignmentStripText extends StripTrackText {
  title: string
  done: string
  reset: string
  resetHint: string
  zoomIn: string
  zoomOut: string
  zoomToggle: string
  wholeVideo: string
  formatOffset: (offsetMs: number) => string
}

function setText(node: HTMLElement, text: string) {
  if (node.textContent !== text) {
    node.textContent = text
  }
}

function prefersMotion() {
  if (typeof window.matchMedia !== 'function') {
    return false
  }
  return window.matchMedia('(prefers-reduced-motion: no-preference)').matches
}

function iconButton(
  className: string,
  testId: string,
  label: string,
  icon: SVGSVGElement
) {
  const button = textButton(className, testId, '')
  button.setAttribute('aria-label', label)
  button.title = label
  button.append(icon)
  return button
}

type Drag = { pointerId: number; x: number; offset: OffsetScrub }

type Pinch = {
  points: Map<number, number>
  startDistance: number
  startSpan: number
  pinned: number
}

type WheelGesture = {
  axis: 'offset' | 'zoom'
  scrolled: number
  offset: OffsetScrub | null
  idle: ReturnType<typeof setTimeout>
}

type KeyRun = {
  offset: OffsetGesture
  value: number
  idle: ReturnType<typeof setTimeout>
}

/**
 * A zoomable timeline over the player for lining the danmaku up with the
 * video. The danmaku shift with a drag, a sideways swipe or scroll, or the
 * arrow keys, and go back to zero with the reset button or a double tap on
 * the value. A vertical scroll, a trackpad pinch or a two-finger pinch zooms.
 */
export class AlignmentStrip {
  private readonly node: HTMLDivElement
  private readonly value: HTMLButtonElement
  private readonly zoomLabel: HTMLButtonElement
  private readonly zoomInButton: HTMLButtonElement
  private readonly zoomOutButton: HTMLButtonElement
  private readonly resetButton: HTMLButtonElement
  private readonly track: StripTrack
  private readonly view = new StripView()

  private lastValueTap = Number.NEGATIVE_INFINITY
  private frame: number | undefined
  private drag: Drag | null = null
  private pinch: Pinch | null = null
  private wheel: WheelGesture | null = null
  private keys: KeyRun | null = null
  private motion = false
  private unwatch: (() => void) | null = null

  constructor(
    private readonly parent: HTMLElement,
    private readonly host: AlignmentStripHost,
    private readonly text: AlignmentStripText
  ) {
    const node = document.createElement('div')
    node.className = 'da-alignment-strip'
    node.setAttribute('data-testid', 'danmaku-alignment-strip')

    this.zoomOutButton = iconButton(
      'da-alignment-strip-icon',
      'danmaku-alignment-strip-zoom-out',
      text.zoomOut,
      zoomIcon(false)
    )
    this.zoomLabel = textButton(
      'da-alignment-strip-zoom-label',
      'danmaku-alignment-strip-zoom',
      ''
    )
    this.zoomLabel.title = text.zoomToggle
    this.zoomInButton = iconButton(
      'da-alignment-strip-icon',
      'danmaku-alignment-strip-zoom-in',
      text.zoomIn,
      zoomIcon(true)
    )
    const zoom = document.createElement('div')
    zoom.className = 'da-alignment-strip-zoom'
    zoom.append(this.zoomOutButton, this.zoomLabel, this.zoomInButton)

    const title = document.createElement('span')
    title.className = 'da-alignment-strip-title'
    title.textContent = text.title

    this.value = textButton(
      'da-alignment-strip-value',
      'danmaku-alignment-strip-value',
      ''
    )
    this.value.title = text.resetHint
    this.resetButton = iconButton(
      'da-alignment-strip-reset',
      'danmaku-alignment-strip-reset',
      text.reset,
      resetIcon()
    )
    const offset = document.createElement('div')
    offset.className = 'da-alignment-strip-offset'
    offset.append(this.value, this.resetButton)

    const done = textButton(
      'da-alignment-strip-done',
      'danmaku-alignment-strip-done',
      text.done
    )

    const head = document.createElement('div')
    head.className = 'da-alignment-strip-head'
    head.append(zoom, title, offset, done)

    this.onClick(this.zoomOutButton, () =>
      this.changeZoom((animate) => this.view.step(1, animate))
    )
    this.onClick(this.zoomLabel, () =>
      this.changeZoom((animate) => this.view.toggle(animate))
    )
    this.onClick(this.zoomInButton, () =>
      this.changeZoom((animate) => this.view.step(-1, animate))
    )
    this.onClick(this.value, () => this.tapValue())
    this.onClick(this.resetButton, () => this.setOffset(0))
    this.onClick(done, () => this.close())

    this.track = new StripTrack(text)
    node.append(head, this.track.node)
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
    this.place(bottom)
    const stopOutside = watchOutsidePress(
      this.node,
      ['pointerdown'],
      (event) => event.composedPath().includes(this.node),
      () => this.close()
    )
    window.addEventListener('keydown', this.handleKey, true)
    window.addEventListener('keyup', this.handleKeyUp, true)
    this.unwatch = () => {
      stopOutside()
      window.removeEventListener('keydown', this.handleKey, true)
      window.removeEventListener('keyup', this.handleKeyUp, true)
    }
    this.lastValueTap = Number.NEGATIVE_INFINITY
    this.motion = prefersMotion()
    this.view.open(duration, currentTime, this.motion)
    this.updateData(data, duration)
    this.updateProgress(currentTime)
  }

  close() {
    if (!this.isOpen()) {
      return
    }
    this.endDrag()
    this.endPinch()
    this.endWheel()
    this.endKeys()
    this.stopFrames()
    this.view.finishZoom()
    this.unwatch?.()
    this.unwatch = null
    this.node.remove()
    this.host.close()
  }

  /**
   * Puts the bottom edge `bottom` px above the bottom of the player, kept
   * inside the player.
   */
  place(bottom: number) {
    const max = this.parent.clientHeight - this.node.offsetHeight - EDGE_GAP
    this.node.style.bottom = `${Math.max(EDGE_GAP, Math.min(bottom, max))}px`
  }

  updateData(data: DensityPoint[], duration: number) {
    this.view.setDuration(duration)
    this.track.setData(data, duration)
    this.render()
  }

  updateProgress(currentTime: number) {
    this.view.seek(currentTime)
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
    setText(this.value, this.text.formatOffset(offsetMs))
    const shifted = offsetMs !== 0
    this.value.classList.toggle('da-alignment-strip-value-shifted', shifted)
    this.resetButton.classList.toggle('da-alignment-strip-reset-idle', !shifted)
    const view = this.view.window()
    const settling = this.track.render(
      view,
      offsetMs,
      this.view.getCurrentTime(),
      this.motion
    )
    if (settling || this.view.isZooming()) {
      this.requestFrame()
    }
    const whole = this.view.isWhole(view.span)
    setText(
      this.zoomLabel,
      whole ? this.text.wholeVideo : formatSpan(view.span)
    )
    this.zoomOutButton.disabled = whole
    this.zoomInButton.disabled = view.span <= this.view.minSpan() + 0.01
  }

  private onClick(button: HTMLButtonElement, action: () => void) {
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      action()
    })
  }

  private changeZoom(change: (animate: boolean) => void) {
    if (this.drag || this.pinch) {
      return
    }
    this.endWheel()
    change(this.motion)
    this.render()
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
    this.view.advance(performance.now())
    const playing = this.host.isPlaying()
    if (playing) {
      this.view.follow(this.host.getCurrentTime())
    }
    this.render()
    if (playing || this.view.isZooming()) {
      this.requestFrame()
    }
  }

  private setOffset(offsetMs: number) {
    if (this.drag) {
      return
    }
    this.endWheel()
    this.endKeys()
    applyOffset(this.host, offsetMs)
  }

  /**
   * Arrow keys shift the offset with every press, auto-repeat included, but
   * save it once, when the key goes up or the presses pause.
   */
  private nudge(stepMs: number) {
    if (this.drag) {
      return
    }
    this.endWheel()
    const run = this.keys ?? this.startKeys()
    clearTimeout(run.idle)
    run.value += stepMs
    run.offset.set(run.value)
    run.idle = setTimeout(() => this.endKeys(), KEY_IDLE_MS)
  }

  private startKeys() {
    const run: KeyRun = {
      offset: new OffsetGesture(this.host),
      value: this.host.getOffset(),
      idle: setTimeout(() => this.endKeys(), KEY_IDLE_MS),
    }
    this.keys = run
    return run
  }

  private endKeys() {
    const run = this.keys
    if (!run) {
      return
    }
    clearTimeout(run.idle)
    this.keys = null
    run.offset.finish()
  }

  private tapValue() {
    const now = performance.now()
    if (now - this.lastValueTap < DOUBLE_TAP_MS) {
      this.lastValueTap = Number.NEGATIVE_INFINITY
      this.setOffset(0)
      return
    }
    this.lastValueTap = now
  }

  private startOffsetGesture(startX: number) {
    this.view.finishZoom()
    this.endKeys()
    return new OffsetScrub(this.host, startX, () => ({
      width: this.track.width(),
      duration: this.view.window().span,
    }))
  }

  private handlePointerDown = (event: PointerEvent) => {
    event.stopPropagation()
    if (event.button !== 0 || this.pinch) {
      return
    }
    if (event.target instanceof Element && event.target.closest('button')) {
      return
    }
    event.preventDefault()
    this.node.setPointerCapture(event.pointerId)
    if (this.drag) {
      this.startPinch(this.drag, event)
      return
    }
    this.endWheel()
    this.drag = {
      pointerId: event.pointerId,
      x: event.clientX,
      offset: this.startOffsetGesture(event.clientX),
    }
    this.node.classList.add('da-alignment-strip-dragging')
  }

  private handlePointerMove = (event: PointerEvent) => {
    const pinch = this.pinch
    if (pinch?.points.has(event.pointerId)) {
      pinch.points.set(event.pointerId, event.clientX)
      this.movePinch(pinch)
      return
    }
    const drag = this.drag
    if (drag?.pointerId !== event.pointerId) {
      return
    }
    drag.x = event.clientX
    drag.offset.move(event.clientX, scrubSpeed(event))
  }

  private handlePointerUp = (event: PointerEvent) => {
    if (this.pinch?.points.has(event.pointerId)) {
      this.endPinch()
      return
    }
    if (this.drag?.pointerId === event.pointerId) {
      this.endDrag()
    }
  }

  private endDrag() {
    const drag = this.drag
    if (!drag) {
      return
    }
    this.drag = null
    this.node.classList.remove('da-alignment-strip-dragging')
    this.release(drag.pointerId)
    drag.offset.finish()
  }

  private release(pointerId: number) {
    if (this.node.hasPointerCapture(pointerId)) {
      this.node.releasePointerCapture(pointerId)
    }
  }

  /**
   * A second finger turns the drag into a pinch: the first finger's shift is
   * undone, and the moment between the fingers stays put while they spread.
   */
  private startPinch(drag: Drag, event: PointerEvent) {
    drag.offset.cancel()
    this.drag = null
    this.node.classList.remove('da-alignment-strip-dragging')
    const { start, span } = this.view.window()
    const middle = this.track.fractionAt((event.clientX + drag.x) / 2)
    this.pinch = {
      points: new Map([
        [drag.pointerId, drag.x],
        [event.pointerId, event.clientX],
      ]),
      startDistance: Math.max(1, Math.abs(event.clientX - drag.x)),
      startSpan: span,
      pinned: start + middle * span,
    }
  }

  private movePinch(pinch: Pinch) {
    const [a, b] = [...pinch.points.values()]
    const distance = Math.max(1, Math.abs(a - b))
    this.view.zoomAround(
      pinch.pinned,
      this.track.fractionAt((a + b) / 2),
      (pinch.startSpan * pinch.startDistance) / distance
    )
    this.render()
  }

  private endPinch() {
    const pinch = this.pinch
    if (!pinch) {
      return
    }
    this.pinch = null
    for (const pointerId of pinch.points.keys()) {
      this.release(pointerId)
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
    if (this.drag || this.pinch) {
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
    const sideways = Math.abs(dx) > Math.abs(dy) && !event.ctrlKey
    const wheel = this.continueWheel(sideways ? 'offset' : 'zoom')
    if (wheel.offset) {
      wheel.scrolled -= dx
      wheel.offset.move(wheel.scrolled, 'normal')
      return
    }
    this.zoomBy(dy, event.clientX)
  }

  private continueWheel(axis: WheelGesture['axis']) {
    const current = this.wheel
    if (current) {
      clearTimeout(current.idle)
      current.idle = setTimeout(() => this.endWheel(), WHEEL_IDLE_MS)
      return current
    }
    const wheel: WheelGesture = {
      axis,
      scrolled: 0,
      offset: axis === 'offset' ? this.startOffsetGesture(0) : null,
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
    wheel.offset?.finish()
  }

  private zoomBy(deltaY: number, clientX: number) {
    const { start, span } = this.view.window()
    if (span <= 0) {
      return
    }
    const at = this.track.fractionAt(clientX)
    this.view.zoomAround(
      start + at * span,
      at,
      span * Math.exp(deltaY * WHEEL_ZOOM_RATE)
    )
    this.render()
  }

  private handleKey = (event: KeyboardEvent) => {
    const modified = event.ctrlKey || event.metaKey || event.altKey
    if (modified || isTypingInto(event)) {
      return
    }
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

  private handleKeyUp = (event: KeyboardEvent) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      this.endKeys()
    }
  }
}
