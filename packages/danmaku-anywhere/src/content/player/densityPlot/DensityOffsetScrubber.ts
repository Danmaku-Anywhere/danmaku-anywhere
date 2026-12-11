import { clampOffset } from '@/common/options/danmakuOptions/formatOffset'
import {
  offsetStep,
  scrubOffset,
} from '@/content/player/densityPlot/scrubOffset'

const COMMIT_DELAY_MS = 400
const DRAG_START_PX = 4

export interface DensityOffsetScrubberHost {
  node: HTMLElement
  width: () => number
  duration: () => number
  getOffset: () => number
  /** Pulls a dragged offset onto a nearby burst unless `free`. */
  snap: (offsetMs: number, free: boolean) => number
  /** The offset that starts the burst nearest the playhead there, if any. */
  nearestBurst: () => number | null
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  /** Whether a press on `target` grabs the chip to move it, not to sync. */
  isMoveHandle: (target: EventTarget | null) => boolean
  setDragging: (mode: DragMode | null) => void
  /** How far a sync drag has pulled the pointer from where it started. */
  pull: (dx: number) => void
  moveChip: (clientX: number, clientY: number) => void
  dropChip: (clientX: number, clientY: number) => void
  exit: () => void
}

export type DragMode = 'sync' | 'move'

type Drag = {
  pointerId: number
  startX: number
  startY: number
  startOffset: number
  mode: DragMode
  started: boolean
}

/**
 * Turns input on the offset chip into offset changes and chip moves. A drag
 * from the move handle moves the chip; a drag from anywhere else on it
 * shifts the danmaku. Offset changes are previewed at once; drags commit on
 * release, wheel and key presses once they settle. Keys only work while
 * pinned.
 */
export class DensityOffsetScrubber {
  private drag: Drag | null = null
  private commitTimer: ReturnType<typeof setTimeout> | undefined
  private pendingOffset: number | null = null
  private dragFrame: number | undefined
  private dragOffset: number | null = null
  private keyboard = false

  constructor(private readonly host: DensityOffsetScrubberHost) {
    host.node.addEventListener('pointerdown', this.handlePointerDown)
    host.node.addEventListener('pointermove', this.handlePointerMove)
    host.node.addEventListener('pointerup', this.handlePointerUp)
    host.node.addEventListener('pointercancel', this.handlePointerUp)
    host.node.addEventListener('dblclick', this.handleDoubleClick)
    host.node.addEventListener('wheel', this.handleWheel, { passive: false })
  }

  setKeyboard(enabled: boolean) {
    if (this.keyboard === enabled) {
      return
    }
    this.keyboard = enabled
    if (enabled) {
      window.addEventListener('keydown', this.handleKeyDown, { capture: true })
    } else {
      window.removeEventListener('keydown', this.handleKeyDown, {
        capture: true,
      })
    }
  }

  detach() {
    this.flushDrag()
    if (
      this.drag?.mode === 'sync' &&
      this.host.getOffset() !== this.drag.startOffset
    ) {
      this.host.commit(this.host.getOffset())
    }
    this.flushCommit()
    this.drag = null
    this.host.setDragging(null)
    this.setKeyboard(false)
    const { node } = this.host
    node.removeEventListener('pointerdown', this.handlePointerDown)
    node.removeEventListener('pointermove', this.handlePointerMove)
    node.removeEventListener('pointerup', this.handlePointerUp)
    node.removeEventListener('pointercancel', this.handlePointerUp)
    node.removeEventListener('dblclick', this.handleDoubleClick)
    node.removeEventListener('wheel', this.handleWheel)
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
      startY: event.clientY,
      startOffset: this.host.getOffset(),
      mode: this.host.isMoveHandle(event.target) ? 'move' : 'sync',
      started: false,
    }
  }

  private handlePointerMove = (event: PointerEvent) => {
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) {
      return
    }
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (!drag.started) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG_START_PX) {
        return
      }
      drag.started = true
      this.host.setDragging(drag.mode)
    }
    if (drag.mode === 'move') {
      this.host.moveChip(event.clientX, event.clientY)
      return
    }
    this.host.pull(dx)
    const raw = scrubOffset(
      drag.startOffset,
      dx,
      this.host.width(),
      this.host.duration()
    )
    this.dragOffset = this.host.snap(raw, event.altKey)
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
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) {
      return
    }
    this.flushDrag()
    this.drag = null
    if (this.host.node.hasPointerCapture(event.pointerId)) {
      this.host.node.releasePointerCapture(event.pointerId)
    }
    if (!drag.started) {
      return
    }
    this.host.setDragging(null)
    if (drag.mode === 'move') {
      this.host.dropChip(event.clientX, event.clientY)
      return
    }
    const offset = this.host.getOffset()
    if (offset !== drag.startOffset) {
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
      case 's':
      case 'S': {
        const next = this.host.nearestBurst()
        if (next === null) {
          return
        }
        this.nudgeTo(next)
        break
      }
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
