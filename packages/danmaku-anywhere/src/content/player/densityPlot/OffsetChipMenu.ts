import type { ChipSide } from '@/content/player/densityPlot/chipPosition'
import { watchOutsidePress } from '@/content/player/densityPlot/watchOutsidePress'

export interface OffsetChipMenuAction {
  label: string
  detail?: string
  title?: string
  disabled?: boolean
  onSelect: () => void
}

/** A number changed one step at a time, with the menu left open. */
export interface OffsetChipMenuStepper {
  kind: 'stepper'
  label: string
  title?: string
  lessLabel: string
  moreLabel: string
  value: () => { text: string; atMin: boolean }
  onStep: (step: 1 | -1) => void
}

export type OffsetChipMenuItem =
  | OffsetChipMenuAction
  | OffsetChipMenuStepper
  | 'separator'

const EDGE_PX = 8
const GAP_PX = 6

/** The chip's menu, opened from its options button or a right-click. */
export class OffsetChipMenu {
  private readonly node: HTMLDivElement
  private anchor: HTMLElement | null = null
  private unwatch: (() => void) | null = null
  private refreshers: (() => void)[] = []

  constructor(
    private readonly parent: HTMLElement,
    private readonly onClose: (restoreFocus: boolean) => void
  ) {
    this.node = document.createElement('div')
    this.node.className = 'da-offset-chip-menu'
    this.node.setAttribute('role', 'menu')
    this.node.setAttribute('data-testid', 'danmaku-offset-chip-menu')
    this.node.addEventListener('contextmenu', (event) => event.preventDefault())
    this.node.addEventListener('keydown', this.handleKey)
    this.node.addEventListener('focusout', this.handleFocusOut)
  }

  isOpen() {
    return this.unwatch !== null
  }

  /**
   * Opens above `anchor`, lined up with the edge of the player it is docked
   * to, or below it when there is no room above.
   */
  open(
    anchor: HTMLElement,
    side: ChipSide,
    label: string,
    items: OffsetChipMenuItem[]
  ) {
    this.close()
    this.anchor = anchor
    this.node.setAttribute('aria-label', label)
    this.refreshers = []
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

    const stopOutside = watchOutsidePress(
      this.node,
      ['pointerdown', 'contextmenu'],
      // A right press is left to the contextmenu event, which the chip
      // routes itself: closing here first would make the chip open the
      // menu again.
      (event) =>
        (event.type === 'pointerdown' && event.button === 2) ||
        this.contains(event.composedPath()),
      () => this.close()
    )
    window.addEventListener('blur', this.handleBlur)
    this.unwatch = () => {
      stopOutside()
      window.removeEventListener('blur', this.handleBlur)
    }
    this.items()[0]?.focus()
  }

  close() {
    if (!this.unwatch) {
      return
    }
    const restoreFocus = this.node.matches(':focus-within')
    this.unwatch()
    this.unwatch = null
    this.node.remove()
    this.anchor = null
    this.onClose(restoreFocus)
  }

  /** Shows the steppers' current values. */
  refresh() {
    for (const refresh of this.refreshers) {
      refresh()
    }
  }

  private contains(path: EventTarget[]) {
    return (
      path.includes(this.node) || (!!this.anchor && path.includes(this.anchor))
    )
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
    if ('kind' in item) {
      return this.renderStepper(item)
    }
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'da-offset-chip-menu-item'
    button.setAttribute('role', 'menuitem')
    button.tabIndex = -1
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

  private renderStepper(item: OffsetChipMenuStepper) {
    const row = document.createElement('div')
    row.className = 'da-offset-chip-menu-stepper'
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', item.label)
    if (item.title) {
      row.title = item.title
    }
    const label = document.createElement('span')
    label.className = 'da-offset-chip-menu-stepper-label'
    label.textContent = item.label
    const value = document.createElement('span')
    value.className = 'da-offset-chip-menu-stepper-value'
    value.setAttribute('aria-live', 'polite')
    const less = this.renderStep('\u2212', item.lessLabel, () =>
      item.onStep(-1)
    )
    const more = this.renderStep('+', item.moreLabel, () => item.onStep(1))
    row.append(label, less, value, more)

    const refresh = () => {
      const { text, atMin } = item.value()
      value.textContent = text
      less.setAttribute('aria-disabled', String(atMin))
    }
    refresh()
    this.refreshers.push(refresh)
    return row
  }

  private renderStep(text: string, label: string, onStep: () => void) {
    const button = document.createElement('button')
    button.type = 'button'
    button.className = 'da-offset-chip-menu-item da-offset-chip-menu-step'
    button.setAttribute('role', 'menuitem')
    button.setAttribute('aria-label', label)
    button.tabIndex = -1
    button.textContent = text
    button.addEventListener('click', (event) => {
      event.stopPropagation()
      if (button.getAttribute('aria-disabled') !== 'true') {
        onStep()
      }
    })
    return button
  }

  private handleBlur = () => this.close()

  private handleFocusOut = (event: FocusEvent) => {
    const next = event.relatedTarget
    if (!(next instanceof Node)) {
      return
    }
    if (!this.node.contains(next) && !this.anchor?.contains(next)) {
      this.close()
    }
  }

  private handleKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' || event.key === 'Tab') {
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
