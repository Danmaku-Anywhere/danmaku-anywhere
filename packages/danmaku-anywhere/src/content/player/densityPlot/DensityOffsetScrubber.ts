import {
  type ContextMenuControl,
  routeContextMenu,
} from '@/common/contextMenu/routeContextMenu'
import type { ScrubDrag } from '@/common/scrub/ScrubDrag'
import { scrubSpeed } from '@/common/scrub/ScrubDrag'
import { FramedPreview } from '@/content/player/densityPlot/FramedPreview'
import { startOffsetScrub } from '@/content/player/densityPlot/scrubOffset'

const DRAG_START_PX = 4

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
  /** How far the chip has been dragged from where it was picked up. */
  moveChip: (dx: number, dy: number) => void
  dropChip: (dx: number, dy: number) => void
  /** Opened by a right-click. */
  menu: ContextMenuControl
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
  scrub: ScrubDrag
  fine: boolean
}

/**
 * Turns input on the offset chip into offset changes, chip moves and its
 * menu. A drag from the move handle moves the chip; a drag from anywhere
 * else on it shifts the danmaku, previewed at once and saved on release. A
 * double-click resets the offset, and a right-click opens the menu.
 */
export class DensityOffsetScrubber {
  private drag: Drag | null = null
  private readonly framed: FramedPreview
  private lastPointerType = ''

  constructor(private readonly host: DensityOffsetScrubberHost) {
    this.framed = new FramedPreview(host.getOffset, host.preview)
    host.node.addEventListener('pointerdown', this.handlePointerDown)
    host.node.addEventListener('pointermove', this.handlePointerMove)
    host.node.addEventListener('pointerup', this.handlePointerUp)
    host.node.addEventListener('pointercancel', this.handlePointerUp)
    host.node.addEventListener('dblclick', this.handleDoubleClick)
    host.node.addEventListener('contextmenu', this.handleContextMenu)
  }

  detach() {
    this.framed.flush()
    if (
      this.drag?.mode === 'sync' &&
      this.host.getOffset() !== this.drag.startOffset
    ) {
      this.host.commit(this.host.getOffset())
    }
    this.drag = null
    this.host.setDragging(null, '')
    const { node } = this.host
    node.removeEventListener('pointerdown', this.handlePointerDown)
    node.removeEventListener('pointermove', this.handlePointerMove)
    node.removeEventListener('pointerup', this.handlePointerUp)
    node.removeEventListener('pointercancel', this.handlePointerUp)
    node.removeEventListener('dblclick', this.handleDoubleClick)
    node.removeEventListener('contextmenu', this.handleContextMenu)
  }

  private handlePointerDown = (event: PointerEvent) => {
    this.lastPointerType = event.pointerType
    if (event.button !== 0 || this.host.isButton(event.target)) {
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
      scrub: startOffsetScrub(event.clientX, this.host.getOffset(), () => ({
        width: this.host.width(),
        duration: this.host.duration(),
      })),
      fine: false,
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
    const drag = this.drag
    if (!drag || event.pointerId !== drag.pointerId) {
      return
    }
    this.framed.flush()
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
    this.host.setDragging(null, event.pointerType)
    if (drag.mode === 'move') {
      this.host.dropChip(
        event.clientX - drag.startX,
        event.clientY - drag.startY
      )
      return
    }
    const offset = this.host.getOffset()
    if (offset !== drag.startOffset) {
      this.host.commit(offset)
    }
  }

  private handleContextMenu = (event: MouseEvent) => {
    event.stopPropagation()
    // Touch browsers fire contextmenu for a long press, which on the chip is
    // the start of a drag; the options button is the menu there.
    if (this.lastPointerType === 'touch' || this.lastPointerType === 'pen') {
      event.preventDefault()
      return
    }
    this.drag = null
    routeContextMenu(event, this.host.menu)
  }

  private handleDoubleClick = (event: MouseEvent) => {
    if (this.host.isButton(event.target)) {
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
