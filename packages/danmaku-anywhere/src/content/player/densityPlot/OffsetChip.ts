import { animate, type AnimationPlaybackControls } from 'motion'
import type {
  ChipPosition,
  ChipSide,
} from '@/content/player/densityPlot/chipPosition'

const SVG_NS = 'http://www.w3.org/2000/svg'
const EDGE_PX = 12
const BADGE_ROOM_PX = 26
const PULL_RESISTANCE = 0.3
const PULL_MAX_PX = 28

const DOCK_SPRING = { type: 'spring', stiffness: 420, damping: 26 } as const
const RELEASE_SPRING = { type: 'spring', stiffness: 520, damping: 18 } as const
const LIFT_SPRING = { type: 'spring', stiffness: 600, damping: 30 } as const
const HINT_DELAY_MS = 200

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

function kebabIcon() {
  const dot = (cy: number) =>
    `M5.6,${cy}a1.4,1.4 0 1,0 2.8,0a1.4,1.4 0 1,0 -2.8,0`
  const svg = icon([dot(2), dot(7), dot(12)], 14, 14)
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
 * The pill above the danmaku timeline. The dotted handle moves it, the
 * options button opens its menu, and the value between them shifts the
 * danmaku. It is the only part of the timeline that takes the pointer.
 */
export class OffsetChip {
  readonly node: HTMLDivElement
  readonly moveHandle: HTMLSpanElement
  readonly syncHandle: HTMLSpanElement
  readonly optionsButton: HTMLButtonElement
  private readonly text: HTMLSpanElement
  private readonly bubble: HTMLDivElement
  private readonly badge: HTMLSpanElement
  private readonly docks: Record<ChipSide, HTMLDivElement>
  private bubbleTimer: ReturnType<typeof setTimeout> | undefined
  private grabX = 0
  private grabY = 0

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

    const options = document.createElement('button')
    options.type = 'button'
    options.className = 'da-offset-chip-options'
    options.setAttribute('aria-haspopup', 'menu')
    options.setAttribute('aria-expanded', 'false')
    options.setAttribute('data-testid', 'danmaku-offset-chip-options')
    options.appendChild(kebabIcon())

    this.bubble = document.createElement('div')
    this.bubble.className = 'da-offset-chip-bubble'
    this.badge = document.createElement('span')
    this.badge.className = 'da-offset-chip-badge'
    node.append(moveHandle, sync, options, this.bubble, this.badge)

    const dock = (side: ChipSide) => {
      const el = document.createElement('div')
      el.className = `da-offset-chip-dock da-offset-chip-dock-${side}`
      return el
    }
    this.docks = { left: dock('left'), right: dock('right') }
    this.node = node
    this.moveHandle = moveHandle
    this.syncHandle = sync
    this.optionsButton = options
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
    this.x = 0
    this.y = 0
    this.scale = 1
    this.render()
    this.node.classList.remove(
      'da-offset-chip-syncing',
      'da-offset-chip-moving',
      'da-offset-chip-menu-open'
    )
    this.node.remove()
    this.docks.left.remove()
    this.docks.right.remove()
  }

  setLabel(text: string, shifted: boolean, ariaText: string) {
    this.text.textContent = text
    this.syncHandle.setAttribute('aria-valuetext', ariaText)
    this.node.classList.toggle('da-offset-chip-shifted', shifted)
  }

  /** Segment mode: `badge` floats above the chip, and the value takes focus. */
  setSegmented(badge: string | null) {
    this.badge.textContent = badge
    this.node.classList.toggle('da-offset-chip-segmented', badge !== null)
    if (badge === null) {
      this.syncHandle.removeAttribute('tabindex')
    } else {
      this.syncHandle.tabIndex = 0
    }
  }

  setTitles(move: string, sync: string, options: string) {
    this.moveHandle.setAttribute('aria-label', move)
    this.syncHandle.setAttribute('aria-label', sync)
    this.optionsButton.setAttribute('aria-label', options)
  }

  setMenuOpen(open: boolean) {
    this.optionsButton.setAttribute('aria-expanded', String(open))
    this.node.classList.toggle('da-offset-chip-menu-open', open)
  }

  setVisible(visible: boolean) {
    this.node.classList.toggle('da-offset-chip-visible', visible)
  }

  setDragging(mode: 'sync' | 'move' | null) {
    this.node.classList.toggle('da-offset-chip-syncing', mode === 'sync')
    this.node.classList.toggle('da-offset-chip-moving', mode === 'move')
    if (mode === 'move') {
      this.hideBubble()
      const handle = this.moveHandle
      this.node.style.transformOrigin = `${handle.offsetLeft + handle.offsetWidth / 2}px 50%`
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

  setPosition({ side, bottom }: ChipPosition) {
    this.node.classList.toggle('da-offset-chip-side-left', side === 'left')
    this.node.classList.toggle('da-offset-chip-side-right', side === 'right')
    this.node.style.bottom = `${bottom}px`
    this.node.style.left = side === 'left' ? `${EDGE_PX}px` : ''
    this.node.style.right = side === 'right' ? `${EDGE_PX}px` : ''
    const roomAbove = this.parent.clientHeight - bottom - this.node.offsetHeight
    this.node.classList.toggle(
      'da-offset-chip-at-top',
      roomAbove < BADGE_ROOM_PX
    )
  }

  /** Holds the chip where it is drawn now, stopping any spring under way. */
  grab() {
    this.springs.x?.stop()
    this.springs.y?.stop()
    this.springs.x = undefined
    this.springs.y = undefined
    this.grabX = this.x
    this.grabY = this.y
  }

  /** Moves the chip by dx, dy from where it was grabbed. */
  moveBy(dx: number, dy: number) {
    this.set('x', this.grabX + dx)
    this.set('y', this.grabY + dy)
  }

  /** The chip's centre in parent px, where it is drawn now. */
  center() {
    const chip = this.node.getBoundingClientRect()
    const parent = this.parent.getBoundingClientRect()
    return {
      x: chip.left + chip.width / 2 - parent.left,
      y: chip.top + chip.height / 2 - parent.top,
    }
  }

  /** Shows where the chip would dock if dropped now. */
  showDocks(preview: ChipPosition) {
    const { offsetWidth, offsetHeight } = this.node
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

  hideBubble() {
    clearTimeout(this.bubbleTimer)
    this.setBubble(null)
  }

  showBubble(text: string) {
    clearTimeout(this.bubbleTimer)
    this.setBubble(text)
  }

  /** Shows `text` above the chip once the pointer has rested on it a moment. */
  hint(text: string) {
    clearTimeout(this.bubbleTimer)
    this.bubbleTimer = setTimeout(() => this.setBubble(text), HINT_DELAY_MS)
  }

  /** Shows `text` above the chip for `ms`. */
  flash(text: string, ms: number) {
    this.setBubble(text)
    clearTimeout(this.bubbleTimer)
    this.bubbleTimer = setTimeout(() => this.setBubble(null), ms)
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
