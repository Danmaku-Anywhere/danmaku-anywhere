import {
  type ContextMenuControl,
  routeContextMenu,
} from '@/common/contextMenu/routeContextMenu'
import type { ScrubDrag } from '@/common/scrub/ScrubDrag'
import { scrubSpeed } from '@/common/scrub/ScrubDrag'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'

const DRAG_START_PX = 4
const TAP_MAX_MS = 500

export interface DensityOffsetScrubberHost {
  node: HTMLElement
  width: () => number
  duration: () => number
  getOffset: () => number
  preview: (offsetMs: number) => void
  commit: (offsetMs: number) => void
  /** Whether a press on `target` grabs the chip to move it, not to sync. */
  isMoveHandle: (target: EventTarget | null) => boolean
  /** Whether `target` is a button of its own that the chip leaves alone. */
  isButton: (target: EventTarget | null) => boolean
  setDragging: (mode: DragMode | null, pointerType: string) => void
  /** Whether a sync drag is in its fine mode. */
  setFine: (fine: boolean) => void
  /** How far a sync drag has pulled the pointer from where it started. */
  pull: (dx: number) => void
  /** The move handle was pressed: hold the chip where it is drawn now. */
  grabChip: () => void
  /** How far the chip has been dragged from where it was picked up. */
  moveChip: (dx: number, dy: number) => void
  dropChip: (dx: number, dy: number) => void
  /** A move that was interrupted: the chip goes back to where it was. */
  cancelMove: () => void
  /** Opened by a right-click. */
  menu: ContextMenuControl
  /** A quick press on the value that let go without moving. */
  tap: (pointerType: string) => void
}

export type DragMode = 'sync' | 'move'

type Drag = {
  pointerId: number
  pointerType: string
  startX: number
  startY: number
  startTime: number
  startOffset: number
  mode: DragMode
  started: boolean
  scrub: ScrubDrag
  fine: boolean
}

/**
 * Turns input on the offset chip into offset changes, chip moves and its
 * menu. A drag from the move handle moves the chip; a drag from anywhere
 * else on it shifts the danmaku, previewed at once and saved on release. A
 * double-click on the value resets the offset, and a right-click opens the
 * menu. One pointer at a time drives it.
 */
export class DensityOffsetScrubber {
  private drag: Drag | null = null
  private readonly framed: FramedPreview

  constructor(private readonly host: DensityOffsetScrubberHost) {
    this.framed = new FramedPreview(host.getOffset, host.preview)
    host.node.addEventListener('pointerdown', this.handlePointerDown)
    host.node.addEventListener('pointermove', this.handlePointerMove)
    host.node.addEventListener('pointerup', this.handlePointerUp)
    host.node.addEventListener('pointercancel', this.handlePointerCancel)
    host.node.addEventListener('lostpointercapture', this.handlePointerCancel)
    host.node.addEventListener('dblclick', this.handleDoubleClick)
    host.node.addEventListener('contextmenu', this.handleContextMenu)
  }

  isDragging() {
    return this.drag !== null
  }

  detach() {
    this.interrupt()
    const { node } = this.host
    node.removeEventListener('pointerdown', this.handlePointerDown)
    node.removeEventListener('pointermove', this.handlePointerMove)
    node.removeEventListener('pointerup', this.handlePointerUp)
    node.removeEventListener('pointercancel', this.handlePointerCancel)
    node.removeEventListener('lostpointercapture', this.handlePointerCancel)
    node.removeEventListener('dblclick', this.handleDoubleClick)
    node.removeEventListener('contextmenu', this.handleContextMenu)
  }

  private handlePointerDown = (event: PointerEvent) => {
    if (event.button !== 0 || this.host.isButton(event.target)) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (this.drag) {
      return
    }
    this.host.node.setPointerCapture(event.pointerId)
    const mode = this.host.isMoveHandle(event.target) ? 'move' : 'sync'
    this.drag = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      startTime: event.timeStamp,
      startOffset: this.host.getOffset(),
      mode,
      started: false,
      scrub: startOffsetScrub(event.clientX, this.host.getOffset(), () => ({
        width: this.host.width(),
        duration: this.host.duration(),
      })),
      fine: false,
    }
    if (mode === 'move') {
      this.host.grabChip()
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
      this.host.setDragging(drag.mode, event.pointerType)
    }
    if (drag.mode === 'move') {
      this.host.moveChip(dx, dy)
      return
    }
    const speed = scrubSpeed(event)
    const fine = speed === 'fine'
    if (fine !== drag.fine) {
      drag.fine = fine
      this.host.setFine(fine)
    }
    this.host.pull(fine ? 0 : dx)
    this.framed.set(drag.scrub.move(event.clientX, speed))
  }

  private handlePointerUp = (event: PointerEvent) => {
    const drag = this.end(event.pointerId)
    if (!drag) {
      return
    }
    if (!drag.started) {
      const quick = event.timeStamp - drag.startTime < TAP_MAX_MS
      if (drag.mode === 'sync' && quick) {
        this.host.tap(event.pointerType)
      }
      return
    }
    if (drag.mode === 'sync') {
      this.framed.set(drag.scrub.move(event.clientX, scrubSpeed(event)))
      this.framed.flush()
    }
    this.host.setDragging(null, event.pointerType)
    if (drag.mode === 'move') {
      this.host.dropChip(
        event.clientX - drag.startX,
        event.clientY - drag.startY
      )
      return
    }
    this.commitIfChanged(drag)
  }

  private handlePointerCancel = (event: PointerEvent) => {
    if (this.drag?.pointerId === event.pointerId) {
      this.interrupt()
    }
  }

  /**
   * Ends the drag without its pointer letting go: an offset already shown is
   * kept, a moved chip goes back, and nothing counts as a tap.
   */
  private interrupt() {
    const drag = this.drag
    if (!drag) {
      return
    }
    this.end(drag.pointerId)
    if (!drag.started) {
      return
    }
    this.host.setDragging(null, drag.pointerType)
    if (drag.mode === 'move') {
      this.host.cancelMove()
      return
    }
    this.commitIfChanged(drag)
  }

  private end(pointerId: number) {
    const drag = this.drag
    if (drag?.pointerId !== pointerId) {
      return null
    }
    this.drag = null
    this.framed.flush()
    if (this.host.node.hasPointerCapture(pointerId)) {
      this.host.node.releasePointerCapture(pointerId)
    }
    return drag
  }

  private commitIfChanged(drag: Drag) {
    const offset = this.host.getOffset()
    if (offset !== drag.startOffset) {
      this.host.commit(offset)
    }
  }

  private handleContextMenu = (event: MouseEvent) => {
    event.stopPropagation()
    // A right-click in the middle of a drag, or the contextmenu a touch or
    // pen fires for a long press, belongs to the press under way.
    if (this.drag) {
      event.preventDefault()
      return
    }
    routeContextMenu(event, this.host.menu)
  }

  private handleDoubleClick = (event: MouseEvent) => {
    if (
      this.host.isButton(event.target) ||
      this.host.isMoveHandle(event.target)
    ) {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    if (this.host.getOffset() === 0) {
      return
    }
    this.host.preview(0)
    this.host.commit(0)
  }
}
