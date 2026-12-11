import { scrubOffset } from '@/content/player/densityPlot/scrubOffset'

const DRAG_START_PX = 4
const LONG_PRESS_MS = 500

export interface DensityOffsetScrubberHost {
  node: HTMLElement
  width: () => number
  duration: () => number
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  /** Whether a press on `target` grabs the chip to move it, not to sync. */
  isMoveHandle: (target: EventTarget | null) => boolean
  setDragging: (mode: DragMode | null) => void
  /** How far a sync drag has pulled the pointer from where it started. */
  pull: (dx: number) => void
  moveChip: (clientX: number, clientY: number) => void
  dropChip: (clientX: number, clientY: number) => void
  /** A right-click, or a long press that has not moved. */
  openMenu: (clientX: number, clientY: number) => void
  /** A press on the value that let go without moving. */
  tap: (pointerType: string) => void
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
 * Turns input on the offset chip into offset changes, chip moves and its
 * menu. A drag from the move handle moves the chip; a drag from anywhere
 * else on it shifts the danmaku, previewed at once and saved on release. A
 * tap on it is passed to the host. A double-click resets the offset. A right-click, or holding a press still,
 * opens the menu, so touch screens get it too.
 */
export class DensityOffsetScrubber {
  private drag: Drag | null = null
  private dragFrame: number | undefined
  private dragOffset: number | null = null
  private longPressTimer: ReturnType<typeof setTimeout> | undefined
  private menuOpenedByPress = false

  constructor(private readonly host: DensityOffsetScrubberHost) {
    host.node.addEventListener('pointerdown', this.handlePointerDown)
    host.node.addEventListener('pointermove', this.handlePointerMove)
    host.node.addEventListener('pointerup', this.handlePointerUp)
    host.node.addEventListener('pointercancel', this.handlePointerUp)
    host.node.addEventListener('dblclick', this.handleDoubleClick)
    host.node.addEventListener('contextmenu', this.handleContextMenu)
  }

  detach() {
    this.flushDrag()
    if (
      this.drag?.mode === 'sync' &&
      this.host.getOffset() !== this.drag.startOffset
    ) {
      this.host.commit(this.host.getOffset())
    }
    this.drag = null
    this.cancelLongPress()
    this.host.setDragging(null)
    const { node } = this.host
    node.removeEventListener('pointerdown', this.handlePointerDown)
    node.removeEventListener('pointermove', this.handlePointerMove)
    node.removeEventListener('pointerup', this.handlePointerUp)
    node.removeEventListener('pointercancel', this.handlePointerUp)
    node.removeEventListener('dblclick', this.handleDoubleClick)
    node.removeEventListener('contextmenu', this.handleContextMenu)
  }

  private handlePointerDown = (event: PointerEvent) => {
    this.menuOpenedByPress = false
    if (event.button !== 0) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    this.host.node.setPointerCapture(event.pointerId)
    this.drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffset: this.host.getOffset(),
      mode: this.host.isMoveHandle(event.target) ? 'move' : 'sync',
      started: false,
    }
    this.cancelLongPress()
    const { clientX, clientY, pointerId } = event
    this.longPressTimer = setTimeout(() => {
      this.longPressTimer = undefined
      if (this.drag?.pointerId !== pointerId || this.drag.started) {
        return
      }
      this.drag = null
      this.menuOpenedByPress = true
      this.host.openMenu(clientX, clientY)
    }, LONG_PRESS_MS)
  }

  private cancelLongPress() {
    clearTimeout(this.longPressTimer)
    this.longPressTimer = undefined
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
      this.cancelLongPress()
      this.host.setDragging(drag.mode)
    }
    if (drag.mode === 'move') {
      this.host.moveChip(event.clientX, event.clientY)
      return
    }
    this.host.pull(dx)
    this.dragOffset = scrubOffset(
      drag.startOffset,
      dx,
      this.host.width(),
      this.host.duration()
    )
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
    this.cancelLongPress()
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
      if (drag.mode === 'sync') {
        this.host.tap(event.pointerType)
      }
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

  private handleContextMenu = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    // Touch browsers fire contextmenu for the same long press.
    if (this.menuOpenedByPress) {
      return
    }
    this.cancelLongPress()
    this.drag = null
    this.host.openMenu(event.clientX, event.clientY)
  }

  private handleDoubleClick = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (this.host.getOffset() === 0) {
      return
    }
    this.host.preview(0)
    this.host.commit(0)
  }
}
