export interface OffsetChipMenuItem {
  label: string
  detail?: string
  title?: string
  onSelect: () => void
}

const EDGE_PX = 8

/** The chip's right-click and long-press menu. */
export class OffsetChipMenu {
  private readonly node: HTMLDivElement

  constructor(
    private readonly parent: HTMLElement,
    private readonly onClose: () => void
  ) {
    this.node = document.createElement('div')
    this.node.className = 'da-offset-chip-menu'
    this.node.setAttribute('role', 'menu')
    this.node.setAttribute('data-testid', 'danmaku-offset-chip-menu')
  }

  /** Opens at x, y in parent px, kept inside the parent. */
  open(x: number, y: number, items: OffsetChipMenuItem[]) {
    this.node.replaceChildren(...items.map((item) => this.renderItem(item)))
    this.parent.appendChild(this.node)
    const maxLeft = this.parent.clientWidth - this.node.offsetWidth - EDGE_PX
    const maxTop = this.parent.clientHeight - this.node.offsetHeight - EDGE_PX
    this.node.style.left = `${Math.max(EDGE_PX, Math.min(x, maxLeft))}px`
    this.node.style.top = `${Math.max(EDGE_PX, Math.min(y - this.node.offsetHeight, maxTop))}px`
    window.addEventListener('pointerdown', this.handleOutside, true)
    window.addEventListener('keydown', this.handleKey, true)
    this.node.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
  }

  close() {
    if (!this.node.isConnected) {
      return
    }
    window.removeEventListener('pointerdown', this.handleOutside, true)
    window.removeEventListener('keydown', this.handleKey, true)
    this.node.remove()
    this.onClose()
  }

  private renderItem(item: OffsetChipMenuItem) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'da-offset-chip-menu-item'
    button.setAttribute('role', 'menuitem')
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

  private handleOutside = (event: PointerEvent) => {
    if (event.composedPath().includes(this.node)) {
      return
    }
    this.close()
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
