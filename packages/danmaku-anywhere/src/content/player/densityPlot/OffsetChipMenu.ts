import type { ChipSide } from '@/content/player/densityPlot/chipPosition'

export interface OffsetChipMenuAction {
  label: string
  detail?: string
  title?: string
  disabled?: boolean
  onSelect: () => void
}

export type OffsetChipMenuItem = OffsetChipMenuAction | 'separator'

const EDGE_PX = 8
const GAP_PX = 6

/** The chip's menu, opened from its options button or a right-click. */
export class OffsetChipMenu {
  private readonly node: HTMLDivElement
  private anchor: HTMLElement | null = null

  constructor(
    private readonly parent: HTMLElement,
    private readonly onClose: (restoreFocus: boolean) => void
  ) {
    this.node = document.createElement('div')
    this.node.className = 'da-offset-chip-menu'
    this.node.setAttribute('role', 'menu')
    this.node.setAttribute('data-testid', 'danmaku-offset-chip-menu')
    this.node.addEventListener('contextmenu', (event) => event.preventDefault())
  }

  isOpen() {
    return this.node.isConnected
  }

  /**
   * Opens above `anchor`, lined up with the edge of the player it is docked
   * to, or below it when there is no room above.
   */
  open(anchor: HTMLElement, side: ChipSide, items: OffsetChipMenuItem[]) {
    this.anchor = anchor
    this.node.replaceChildren(...items.map((item) => this.renderItem(item)))
    this.parent.appendChild(this.node)

    const parentRect = this.parent.getBoundingClientRect()
    const anchorRect = anchor.getBoundingClientRect()
    const { offsetHeight } = this.node
    const above = anchorRect.top - parentRect.top - GAP_PX - offsetHeight
    const below = anchorRect.bottom - parentRect.top + GAP_PX
    const top = above >= EDGE_PX ? above : below
    const maxTop = this.parent.clientHeight - offsetHeight - EDGE_PX
    this.node.style.top = `${Math.max(EDGE_PX, Math.min(top, maxTop))}px`
    if (side === 'left') {
      this.node.style.left = `${Math.max(EDGE_PX, anchorRect.left - parentRect.left)}px`
      this.node.style.right = ''
    } else {
      this.node.style.right = `${Math.max(EDGE_PX, parentRect.right - anchorRect.right)}px`
      this.node.style.left = ''
    }
    this.node.classList.toggle('da-offset-chip-menu-below', top !== above)

    window.addEventListener('pointerdown', this.handlePointerDown, true)
    window.addEventListener('contextmenu', this.handleContextMenu, true)
    window.addEventListener('keydown', this.handleKey, true)
    this.items()[0]?.focus()
  }

  close() {
    if (!this.isOpen()) {
      return
    }
    const restoreFocus = this.node.matches(':focus-within')
    window.removeEventListener('pointerdown', this.handlePointerDown, true)
    window.removeEventListener('contextmenu', this.handleContextMenu, true)
    window.removeEventListener('keydown', this.handleKey, true)
    this.node.remove()
    this.anchor = null
    this.onClose(restoreFocus)
  }

  private items() {
    return [
      ...this.node.querySelectorAll<HTMLButtonElement>(
        '[role="menuitem"]:not(:disabled)'
      ),
    ]
  }

  private renderItem(item: OffsetChipMenuItem) {
    if (item === 'separator') {
      const separator = document.createElement('div')
      separator.className = 'da-offset-chip-menu-separator'
      separator.setAttribute('role', 'separator')
      return separator
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'da-offset-chip-menu-item'
    button.setAttribute('role', 'menuitem')
    button.disabled = item.disabled ?? false
    if (item.title) {
      button.title = item.title
    }
    const label = document.createElement('span')
    label.textContent = item.label
    button.appendChild(label)
    if (item.detail) {
      const detail = document.createElement('span')
      detail.className = 'da-offset-chip-menu-detail'
      detail.textContent = item.detail
      button.appendChild(detail)
    }
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      this.close()
      item.onSelect()
    })
    return button
  }

  private isInside(event: Event) {
    const path = event.composedPath()
    return (
      path.includes(this.node) || (!!this.anchor && path.includes(this.anchor))
    )
  }

  // A right press is left to the contextmenu event, which the chip routes
  // itself: closing here first would make the chip open the menu again.
  private handlePointerDown = (event: PointerEvent) => {
    if (event.button === 2 || this.isInside(event)) {
      return
    }
    this.close()
  }

  private handleContextMenu = (event: MouseEvent) => {
    if (this.isInside(event)) {
      return
    }
    this.close()
  }

  private handleKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      this.close()
      return
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
      return
    }
    event.preventDefault()
    event.stopPropagation()
    const items = this.items()
    if (items.length === 0) {
      return
    }
    const current = items.findIndex((item) => item.matches(':focus'))
    const step = event.key === 'ArrowDown' ? 1 : -1
    items[(current + step + items.length) % items.length].focus()
  }
}
