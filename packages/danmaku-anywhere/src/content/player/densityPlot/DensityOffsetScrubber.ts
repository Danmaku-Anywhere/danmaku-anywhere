import { clampOffset } from '@/common/options/danmakuOptions/formatOffset'
import {
  offsetStep,
  scrubOffset,
} from '@/content/player/densityPlot/scrubOffset'

const COMMIT_DELAY_MS = 400

export interface DensityOffsetScrubberHost {
  node: SVGSVGElement
  width: () => number
  duration: () => number
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  setDragging: (dragging: boolean) => void
  exit: () => void
}

/**
 * Turns pointer, wheel and keyboard input on the density bar into offset
 * changes. Every change is previewed at once; drags commit on release, wheel
 * and key presses once they settle.
 */
export class DensityOffsetScrubber {
  private drag: {
    pointerId: number
    startX: number
    startOffset: number
  } | null = null
  private commitTimer: ReturnType<typeof setTimeout> | undefined
  private pendingOffset: number | null = null
  private dragFrame: number | undefined
  private dragOffset: number | null = null

  constructor(private readonly host: DensityOffsetScrubberHost) {
    host.node.addEventListener('pointerdown', this.handlePointerDown)
    host.node.addEventListener('pointermove', this.handlePointerMove)
    host.node.addEventListener('pointerup', this.handlePointerUp)
    host.node.addEventListener('pointercancel', this.handlePointerUp)
    host.node.addEventListener('dblclick', this.handleDoubleClick)
    host.node.addEventListener('wheel', this.handleWheel, { passive: false })
    window.addEventListener('keydown', this.handleKeyDown, { capture: true })
  }

  detach() {
    this.flushDrag()
    if (this.drag && this.host.getOffset() !== this.drag.startOffset) {
      this.host.commit(this.host.getOffset())
    }
    this.flushCommit()
    this.drag = null
    this.host.setDragging(false)
    const { node } = this.host
    node.removeEventListener('pointerdown', this.handlePointerDown)
    node.removeEventListener('pointermove', this.handlePointerMove)
    node.removeEventListener('pointerup', this.handlePointerUp)
    node.removeEventListener('pointercancel', this.handlePointerUp)
    node.removeEventListener('dblclick', this.handleDoubleClick)
    node.removeEventListener('wheel', this.handleWheel)
    window.removeEventListener('keydown', this.handleKeyDown, { capture: true })
  }

  private handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    this.flushCommit()
    this.host.node.setPointerCapture(event.pointerId)
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startOffset: this.host.getOffset(),
    }
    this.host.setDragging(true)
  }

  private handlePointerMove = (event: PointerEvent) => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) {
      return
    }
    const next = scrubOffset(
      this.drag.startOffset,
      event.clientX - this.drag.startX,
      this.host.width(),
      this.host.duration()
    )
    this.dragOffset = next
    this.dragFrame ??= requestAnimationFrame(() => this.flushDrag())
  }

  private flushDrag() {
    if (this.dragFrame !== undefined) {
      cancelAnimationFrame(this.dragFrame)
      this.dragFrame = undefined
    }
    const next = this.dragOffset
    this.dragOffset = null
    if (next !== null && next !== this.host.getOffset()) {
      this.host.preview(next)
    }
  }

  private handlePointerUp = (event: PointerEvent) => {
    if (!this.drag || event.pointerId !== this.drag.pointerId) {
      return
    }
    const { startOffset } = this.drag
    this.flushDrag()
    this.drag = null
    this.host.setDragging(false)
    if (this.host.node.hasPointerCapture(event.pointerId)) {
      this.host.node.releasePointerCapture(event.pointerId)
    }
    const offset = this.host.getOffset()
    if (offset !== startOffset) {
      this.host.commit(offset)
    }
  }

  private handleDoubleClick = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    this.nudgeTo(0)
    this.flushCommit()
  }

  private handleWheel = (event: WheelEvent) => {
    event.preventDefault()
    event.stopPropagation()
    const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY)
    const delta = horizontal ? event.deltaX : -event.deltaY
    if (delta === 0) {
      return
    }
    this.nudgeBy(Math.sign(delta) * offsetStep(event))
  }

  private handleKeyDown = (event: KeyboardEvent) => {
    switch (event.key) {
      case 'Escape':
      case 'Enter':
        this.flushCommit()
        this.host.exit()
        break
      case 'ArrowLeft':
        this.nudgeBy(-offsetStep(event))
        break
      case 'ArrowRight':
        this.nudgeBy(offsetStep(event))
        break
      default:
        return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
  }

  private nudgeBy(deltaMs: number) {
    if (this.drag) {
      return
    }
    this.nudgeTo(this.host.getOffset() + deltaMs)
  }

  private nudgeTo(offsetMs: number) {
    const next = clampOffset(offsetMs)
    if (next === this.host.getOffset()) {
      return
    }
    this.host.preview(next)
    this.pendingOffset = next
    clearTimeout(this.commitTimer)
    this.commitTimer = setTimeout(() => this.flushCommit(), COMMIT_DELAY_MS)
  }

  private flushCommit() {
    clearTimeout(this.commitTimer)
    this.commitTimer = undefined
    if (this.pendingOffset === null) {
      return
    }
    const offset = this.pendingOffset
    this.pendingOffset = null
    this.host.commit(offset)
  }
}
