import {
  type ContextMenuControl,
  routeContextMenu,
} from '@/common/contextMenu/routeContextMenu'
import { type ScrubSpeed, scrubSpeed } from '@/common/scrub/ScrubDrag'
import {
  OffsetScrub,
  type OffsetTarget,
} from '@/content/player/densityPlot/OffsetGesture'

const DRAG_START_PX = 4
const TAP_MAX_MS = 500

/** What a drag of the value changes, from the press until it lets go. */
export interface SyncDrag {
  move: (x: number, speed: ScrubSpeed, time: number) => void
  finish: () => void
}

export interface DensityOffsetScrubberHost extends OffsetTarget {
  node: HTMLElement
  width: () => number
  duration: () => number
  /** In segment mode, the drag that takes the place of the offset's. */
  startSegmentDrag: (start: { x: number; time: number }) => SyncDrag | null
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
  /** Asked for by a double-click on the value. */
  resetOffset: () => void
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
  started: boolean
} & ({ mode: 'move' } | { mode: 'sync'; sync: SyncDrag; fine: boolean })

/**
 * Turns input on the offset chip into offset changes, chip moves and its
 * menu. A drag from the move handle moves the chip; a drag from anywhere
 * else on it shifts the danmaku, previewed at once and saved on release. A
 * double-click on the value resets the offset, and a right-click opens the
 * menu. One pointer at a time drives it.
 */
export class DensityOffsetScrubber {
  private drag: Drag | null = null

  constructor(private readonly host: DensityOffsetScrubberHost) {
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
    const start = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      startTime: event.timeStamp,
      started: false,
    }
    if (this.host.isMoveHandle(event.target)) {
      this.drag = { ...start, mode: 'move' }
      this.host.grabChip()
      return
    }
    this.drag = {
      ...start,
      mode: 'sync',
      sync: this.startSyncDrag(event),
      fine: false,
    }
  }

  private startSyncDrag(event: PointerEvent): SyncDrag {
    const segmentDrag = this.host.startSegmentDrag({
      x: event.clientX,
      time: event.timeStamp,
    })
    if (segmentDrag) {
      return segmentDrag
    }
    return new OffsetScrub(this.host, event.clientX, () => ({
      width: this.host.width(),
      duration: this.host.duration(),
    }))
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
    drag.sync.move(event.clientX, speed, event.timeStamp)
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
    this.host.setDragging(null, event.pointerType)
    if (drag.mode === 'move') {
      this.host.dropChip(
        event.clientX - drag.startX,
        event.clientY - drag.startY
      )
      return
    }
    drag.sync.move(event.clientX, scrubSpeed(event), event.timeStamp)
    drag.sync.finish()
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
    drag.sync.finish()
  }

  private end(pointerId: number) {
    const drag = this.drag
    if (drag?.pointerId !== pointerId) {
      return null
    }
    this.drag = null
    if (this.host.node.hasPointerCapture(pointerId)) {
      this.host.node.releasePointerCapture(pointerId)
    }
    return drag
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
    this.host.resetOffset()
  }
}
