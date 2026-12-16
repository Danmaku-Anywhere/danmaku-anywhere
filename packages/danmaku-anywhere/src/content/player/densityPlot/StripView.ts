const ZOOMED_SPAN_SEC = 20
const MIN_SPAN_SEC = 5
const ZOOM_STEPS_SEC = [5, 10, 20, 60, 300]
const ZOOM_MS = 600
const SEEK_SEC = 1
const WHOLE_TOLERANCE_SEC = 0.05
const STEP_MARGIN_SEC = 0.5

type Zoom = { from: number; to: number; startedAt: number }

export interface StripWindow {
  start: number
  span: number
}

/**
 * Which stretch of the video the alignment strip shows. The playhead sits at
 * `anchor`, a fraction of the width, unless that would show time before the
 * start or after the end of the video. A zoom around a pointer can leave the
 * anchor outside 0 to 1, with the playhead off screen, until the video plays
 * or seeks.
 */
export class StripView {
  private duration = 0
  private currentTime = 0
  private span = ZOOMED_SPAN_SEC
  private anchor = 0.5
  private zoom: Zoom | null = null

  /** Starts zoomed in around `currentTime`, zooming in from the whole video when `animate`. */
  open(duration: number, currentTime: number, animate: boolean) {
    this.duration = duration
    this.currentTime = currentTime
    this.anchor = 0.5
    this.zoom = null
    const zoomed = this.zoomedSpan()
    this.span = zoomed
    if (animate && !this.isWhole(zoomed)) {
      this.span = duration
      this.startZoom(zoomed)
    }
  }

  setDuration(duration: number) {
    this.duration = duration
  }

  getCurrentTime() {
    return this.currentTime
  }

  window(): StripWindow {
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

  isWhole(span = this.window().span) {
    return span >= this.duration - WHOLE_TOLERANCE_SEC
  }

  minSpan() {
    return Math.min(MIN_SPAN_SEC, this.duration)
  }

  isZooming() {
    return this.zoom !== null
  }

  /** Jumps a running zoom to where it was heading. */
  finishZoom() {
    if (this.zoom) {
      this.span = this.zoom.to
      this.zoom = null
    }
  }

  /** Moves a running zoom on to `now`, from `performance.now()`. */
  advance(now: number) {
    const zoom = this.zoom
    if (!zoom) {
      return
    }
    const progress = (now - zoom.startedAt) / ZOOM_MS
    if (progress >= 1) {
      this.finishZoom()
      return
    }
    const eased = 1 - (1 - progress) ** 3
    const from = Math.log(zoom.from)
    this.span = Math.exp(from + (Math.log(zoom.to) - from) * eased)
  }

  /** A jump in time, such as a seek, brings the playhead back to the middle. */
  seek(currentTime: number) {
    if (Math.abs(currentTime - this.currentTime) > SEEK_SEC) {
      this.anchor = 0.5
    }
    this.currentTime = currentTime
  }

  /** While the video plays, the view keeps the playhead in sight. */
  follow(currentTime: number) {
    this.currentTime = currentTime
    this.anchor = Math.max(0, Math.min(1, this.anchor))
  }

  /** Sets the span with the moment `pinned` drawn at fraction `at` of the width. */
  zoomAround(pinned: number, at: number, span: number) {
    this.zoom = null
    const next = Math.max(this.minSpan(), Math.min(this.duration, span))
    this.span = next
    this.anchor = (this.currentTime - (pinned - at * next)) / next
  }

  /** Switches between the zoomed span and the whole video, around the playhead. */
  toggle(animate: boolean) {
    const target = this.isWhole(this.settledSpan())
      ? this.zoomedSpan()
      : this.duration
    this.zoomTo(target, animate)
  }

  /** Steps to the next preset span around the playhead: 1 zooms out, -1 zooms in. */
  step(direction: 1 | -1, animate: boolean) {
    const span = this.settledSpan()
    const steps = [...this.presets(), this.duration]
    const next =
      direction === 1
        ? steps.find((step) => step > span + STEP_MARGIN_SEC)
        : steps.findLast((step) => step < span - STEP_MARGIN_SEC)
    if (next !== undefined) {
      this.zoomTo(next, animate)
    }
  }

  private settledSpan() {
    return this.zoom?.to ?? this.window().span
  }

  private zoomTo(span: number, animate: boolean) {
    this.anchor = 0.5
    if (!animate) {
      this.zoom = null
      this.span = span
      return
    }
    this.span = this.window().span
    this.startZoom(span)
  }

  private startZoom(span: number) {
    this.zoom = { from: this.span, to: span, startedAt: performance.now() }
  }

  /** The preset spans shorter than the video by more than a step's margin. */
  private presets() {
    return ZOOM_STEPS_SEC.filter(
      (step) => step < this.duration - STEP_MARGIN_SEC
    )
  }

  /**
   * 20 seconds, or on a video not much longer than that the longest preset
   * that still shows less than the whole video.
   */
  private zoomedSpan() {
    const presets = this.presets().filter((step) => step <= ZOOMED_SPAN_SEC)
    return presets.at(-1) ?? this.duration
  }
}
