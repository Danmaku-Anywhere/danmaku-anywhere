import type { ChipPosition } from '@/content/player/densityPlot/chipPosition'

const SVG_NS = 'http://www.w3.org/2000/svg'

function gripIcon(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', '8')
  svg.setAttribute('height', '12')
  svg.setAttribute('viewBox', '0 0 8 12')
  svg.setAttribute('fill', 'currentColor')
  for (const cy of [2, 6, 10]) {
    for (const cx of [2, 6]) {
      const dot = document.createElementNS(SVG_NS, 'circle')
      dot.setAttribute('cx', String(cx))
      dot.setAttribute('cy', String(cy))
      dot.setAttribute('r', '1.2')
      svg.appendChild(dot)
    }
  }
  return svg
}

/**
 * The pill that sits above the danmaku timeline: it shows the offset and is
 * the only part of the timeline that takes the pointer.
 */
export class OffsetChip {
  readonly node: HTMLDivElement
  private readonly text: HTMLSpanElement
  private readonly bubble: HTMLDivElement
  private bubbleTimer: ReturnType<typeof setTimeout> | undefined
  private pinnedTip: string | null = null

  constructor(private readonly parent: HTMLElement) {
    const node = document.createElement('div')
    node.className = 'da-offset-chip'
    node.setAttribute('role', 'slider')
    node.setAttribute('data-testid', 'danmaku-offset-chip')
    this.text = document.createElement('span')
    this.text.className = 'da-offset-chip-value'
    this.bubble = document.createElement('div')
    this.bubble.className = 'da-offset-chip-bubble'
    node.append(gripIcon(), this.text, this.bubble)
    this.node = node
  }

  mount() {
    if (!this.node.isConnected) {
      this.parent.appendChild(this.node)
    }
  }

  unmount() {
    clearTimeout(this.bubbleTimer)
    this.node.remove()
  }

  setLabel(text: string, shifted: boolean, ariaText: string) {
    this.text.textContent = text
    this.node.setAttribute('aria-valuetext', ariaText)
    this.node.classList.toggle('da-offset-chip-shifted', shifted)
  }

  setVisible(visible: boolean) {
    this.node.classList.toggle('da-offset-chip-visible', visible)
  }

  setPinned(pinned: boolean, tip: string | null) {
    this.node.classList.toggle('da-offset-chip-pinned', pinned)
    this.pinnedTip = pinned ? tip : null
    this.setBubble(this.pinnedTip)
  }

  setDragging(dragging: boolean) {
    this.node.classList.toggle('da-offset-chip-dragging', dragging)
  }

  setPosition({ side, bottom }: ChipPosition) {
    this.node.classList.remove('da-offset-chip-moving')
    this.node.classList.toggle('da-offset-chip-side-left', side === 'left')
    this.node.classList.toggle('da-offset-chip-side-right', side === 'right')
    this.node.style.top = ''
    this.node.style.bottom = `${bottom}px`
    this.node.style.left = side === 'left' ? '12px' : ''
    this.node.style.right = side === 'right' ? '12px' : ''
  }

  /** Follows the pointer while the chip is being moved; x, y in parent px. */
  moveTo(x: number, y: number) {
    const { offsetWidth, offsetHeight } = this.node
    this.node.classList.add('da-offset-chip-moving')
    this.node.style.right = ''
    this.node.style.bottom = ''
    this.node.style.left = `${x - offsetWidth / 2}px`
    this.node.style.top = `${y - offsetHeight / 2}px`
  }

  /** Shows `text` above the chip for `ms`, then falls back to the pinned tip. */
  flash(text: string, ms: number) {
    this.setBubble(text)
    clearTimeout(this.bubbleTimer)
    this.bubbleTimer = setTimeout(() => this.setBubble(this.pinnedTip), ms)
  }

  private setBubble(text: string | null) {
    if (text) {
      this.bubble.textContent = text
    }
    this.bubble.classList.toggle('da-offset-chip-bubble-visible', !!text)
  }
}
