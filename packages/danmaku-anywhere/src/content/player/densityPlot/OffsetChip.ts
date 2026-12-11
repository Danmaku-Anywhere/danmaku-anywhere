import { animate, type AnimationPlaybackControls } from 'motion'
import type {
  ChipPosition,
  ChipSide,
} from '@/content/player/densityPlot/chipPosition'

const SVG_NS = 'http://www.w3.org/2000/svg'
const EDGE_PX = 12
const PULL_RESISTANCE = 0.3
const PULL_MAX_PX = 28

const DOCK_SPRING = { type: 'spring', stiffness: 420, damping: 26 } as const
const RELEASE_SPRING = { type: 'spring', stiffness: 520, damping: 18 } as const
const LIFT_SPRING = { type: 'spring', stiffness: 600, damping: 30 } as const

function icon(paths: string[], width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(width))
  svg.setAttribute('height', String(height))
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.setAttribute('aria-hidden', 'true')
  for (const d of paths) {
    const path = document.createElementNS(SVG_NS, 'path')
    path.setAttribute('d', d)
    svg.appendChild(path)
  }
  return svg
}

function gripIcon() {
  const dot = (cx: number, cy: number) =>
    `M${cx - 1.2},${cy}a1.2,1.2 0 1,0 2.4,0a1.2,1.2 0 1,0 -2.4,0`
  const svg = icon(
    [2, 6, 10].flatMap((cy) => [dot(2, cy), dot(6, cy)]),
    8,
    12
  )
  svg.setAttribute('fill', 'currentColor')
  return svg
}

function chevron(direction: 'left' | 'right') {
  const svg = icon(
    [direction === 'left' ? 'M5,1 L1,5 L5,9' : 'M1,1 L5,5 L1,9'],
    6,
    10
  )
  svg.setAttribute('fill', 'none')
  svg.setAttribute('stroke', 'currentColor')
  svg.setAttribute('stroke-width', '1.6')
  svg.setAttribute('stroke-linecap', 'round')
  svg.setAttribute('stroke-linejoin', 'round')
  return svg
}

/**
 * The pill above the danmaku timeline. The dotted handle moves it; the rest
 * of it shifts the danmaku. It is the only part of the timeline that takes
 * the pointer.
 */
export class OffsetChip {
  readonly node: HTMLDivElement
  readonly moveHandle: HTMLSpanElement
  readonly syncHandle: HTMLSpanElement
  private readonly text: HTMLSpanElement
  private readonly bubble: HTMLDivElement
  private readonly docks: Record<ChipSide, HTMLDivElement>
  private bubbleTimer: ReturnType<typeof setTimeout> | undefined
  private pinnedTip: string | null = null

  private x = 0
  private y = 0
  private scale = 1
  private readonly springs: Partial<
    Record<'x' | 'y' | 'scale', AnimationPlaybackControls>
  > = {}

  constructor(private readonly parent: HTMLElement) {
    const node = document.createElement('div')
    node.className = 'da-offset-chip'
    node.setAttribute('data-testid', 'danmaku-offset-chip')

    const moveHandle = document.createElement('span')
    moveHandle.className = 'da-offset-chip-move'
    moveHandle.setAttribute('data-testid', 'danmaku-offset-chip-move')
    moveHandle.appendChild(gripIcon())

    const sync = document.createElement('span')
    sync.className = 'da-offset-chip-sync'
    sync.setAttribute('role', 'slider')
    this.text = document.createElement('span')
    this.text.className = 'da-offset-chip-value'
    sync.append(chevron('left'), this.text, chevron('right'))

    this.bubble = document.createElement('div')
    this.bubble.className = 'da-offset-chip-bubble'
    node.append(moveHandle, sync, this.bubble)

    const dock = (side: ChipSide) => {
      const el = document.createElement('div')
      el.className = `da-offset-chip-dock da-offset-chip-dock-${side}`
      return el
    }
    this.docks = { left: dock('left'), right: dock('right') }
    this.node = node
    this.moveHandle = moveHandle
    this.syncHandle = sync
  }

  mount() {
    if (!this.node.isConnected) {
      this.parent.append(this.docks.left, this.docks.right, this.node)
    }
  }

  unmount() {
    clearTimeout(this.bubbleTimer)
    for (const spring of Object.values(this.springs)) {
      spring.stop()
    }
    this.node.remove()
    this.docks.left.remove()
    this.docks.right.remove()
  }

  setLabel(text: string, shifted: boolean, ariaText: string) {
    this.text.textContent = text
    this.syncHandle.setAttribute('aria-valuetext', ariaText)
    this.node.classList.toggle('da-offset-chip-shifted', shifted)
  }

  setTitles(move: string, sync: string) {
    this.moveHandle.setAttribute('aria-label', move)
    this.syncHandle.setAttribute('aria-label', sync)
  }

  setVisible(visible: boolean) {
    this.node.classList.toggle('da-offset-chip-visible', visible)
  }

  setPinned(pinned: boolean, tip: string | null) {
    this.node.classList.toggle('da-offset-chip-pinned', pinned)
    this.pinnedTip = pinned ? tip : null
    this.setBubble(this.pinnedTip)
  }

  setDragging(mode: 'sync' | 'move' | null) {
    this.node.classList.toggle('da-offset-chip-syncing', mode === 'sync')
    this.node.classList.toggle('da-offset-chip-moving', mode === 'move')
    if (mode === 'move') {
      this.setBubble(null)
      this.spring('scale', 1.08, LIFT_SPRING)
    }
    if (mode === null) {
      this.docks.left.classList.remove('da-offset-chip-dock-visible')
      this.docks.right.classList.remove('da-offset-chip-dock-visible')
      this.spring('x', 0, RELEASE_SPRING)
    }
  }

  /** A sync drag pulls the chip a little way after the pointer. */
  pull(dx: number) {
    const pulled =
      Math.sign(dx) * Math.min(PULL_MAX_PX, Math.abs(dx) * PULL_RESISTANCE)
    this.set('x', pulled)
  }

  /** A short pulse when a burst snaps onto the playhead. */
  bump() {
    this.springs.scale?.stop()
    this.springs.scale = animate(1.12, 1, {
      ...RELEASE_SPRING,
      onUpdate: (value) => {
        this.scale = value
        this.render()
      },
    })
  }

  setPosition({ side, bottom }: ChipPosition) {
    this.node.classList.toggle('da-offset-chip-side-left', side === 'left')
    this.node.classList.toggle('da-offset-chip-side-right', side === 'right')
    this.node.style.bottom = `${bottom}px`
    this.node.style.left = side === 'left' ? `${EDGE_PX}px` : ''
    this.node.style.right = side === 'right' ? `${EDGE_PX}px` : ''
  }

  /**
   * Follows the pointer while the chip is being moved, and shows where it
   * would dock; x, y in parent px.
   */
  moveTo(x: number, y: number, preview: ChipPosition) {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight } = this.node
    this.set('x', x - offsetLeft - offsetWidth / 2)
    this.set('y', y - offsetTop - offsetHeight / 2)
    for (const side of ['left', 'right'] as const) {
      const dock = this.docks[side]
      dock.style.bottom = `${preview.bottom}px`
      dock.style.width = `${offsetWidth}px`
      dock.style.height = `${offsetHeight}px`
      dock.classList.add('da-offset-chip-dock-visible')
      dock.classList.toggle('da-offset-chip-dock-target', side === preview.side)
    }
  }

  /** Docks the chip at `position`, springing from where it was dropped. */
  dropAt(position: ChipPosition) {
    const fromLeft = this.node.offsetLeft + this.x
    const fromTop = this.node.offsetTop + this.y
    this.setPosition(position)
    this.x = fromLeft - this.node.offsetLeft
    this.y = fromTop - this.node.offsetTop
    this.render()
    this.spring('x', 0, DOCK_SPRING)
    this.spring('y', 0, DOCK_SPRING)
    this.spring('scale', 1, DOCK_SPRING)
  }

  /** Shows `text` above the chip for `ms`, then falls back to the pinned tip. */
  flash(text: string, ms: number) {
    this.setBubble(text)
    clearTimeout(this.bubbleTimer)
    this.bubbleTimer = setTimeout(() => this.setBubble(this.pinnedTip), ms)
  }

  private set(key: 'x' | 'y', value: number) {
    this.springs[key]?.stop()
    this.springs[key] = undefined
    this[key] = value
    this.render()
  }

  private spring(
    key: 'x' | 'y' | 'scale',
    to: number,
    options: typeof DOCK_SPRING | typeof RELEASE_SPRING | typeof LIFT_SPRING
  ) {
    this.springs[key]?.stop()
    this.springs[key] = animate(this[key], to, {
      ...options,
      onUpdate: (value) => {
        this[key] = value
        this.render()
      },
    })
  }

  private render() {
    this.node.style.transform = `translate(${this.x}px, ${this.y}px) scale(${this.scale})`
  }

  private setBubble(text: string | null) {
    if (text) {
      this.bubble.textContent = text
    }
    this.bubble.classList.toggle('da-offset-chip-bubble-visible', !!text)
  }
}
