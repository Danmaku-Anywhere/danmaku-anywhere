import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DensityOffsetScrubber } from '@/content/player/densityPlot/DensityOffsetScrubber'

const WIDTH = 1000
const DURATION = 100
const attached: DensityOffsetScrubber[] = []

function setup(initialOffset = 0) {
  const node = document.createElement('div')
  const moveHandle = document.createElement('span')
  const button = document.createElement('button')
  node.append(moveHandle, button)
  Object.assign(node, {
    setPointerCapture: () => undefined,
    releasePointerCapture: () => undefined,
    hasPointerCapture: () => true,
  })
  document.body.appendChild(node)
  const state = {
    offset: initialOffset,
    previews: [] as number[],
    commits: [] as number[],
    moves: [] as [number, number][],
    pulls: [] as number[],
    modes: [] as (string | null)[],
    drops: [] as [number, number][],
    menus: 0,
    menuOpen: false,
    grabs: 0,
    cancelledMoves: 0,
    taps: [] as string[],
    fines: [] as boolean[],
  }
  const scrubber = new DensityOffsetScrubber({
    node,
    width: () => WIDTH,
    duration: () => DURATION,
    getOffset: () => state.offset,
    preview: (offset) => {
      state.offset = offset
      state.previews.push(offset)
    },
    commit: (offset) => {
      state.commits.push(offset)
    },
    startSegmentDrag: () => null,
    resetOffset: () => {
      state.offset = 0
      state.previews.push(0)
      state.commits.push(0)
    },
    isMoveHandle: (target) => target === moveHandle,
    isButton: (target) => target === button,
    setDragging: (mode) => {
      state.modes.push(mode)
    },
    pull: (dx) => {
      state.pulls.push(dx)
    },
    grabChip: () => {
      state.grabs += 1
    },
    cancelMove: () => {
      state.cancelledMoves += 1
    },
    moveChip: (x, y) => {
      state.moves.push([x, y])
    },
    dropChip: (x, y) => {
      state.drops.push([x, y])
    },
    menu: {
      isOpen: () => state.menuOpen,
      open: () => {
        state.menus += 1
        state.menuOpen = true
      },
      close: () => {
        state.menuOpen = false
      },
    },
    tap: (pointerType) => {
      state.taps.push(pointerType)
    },
    setFine: (fine) => {
      state.fines.push(fine)
    },
  })
  attached.push(scrubber)
  return { node, moveHandle, button, state, scrubber }
}

let clock = 0

function pointer(
  node: Element,
  type: string,
  clientX: number,
  clientY = 100,
  pointerType = 'mouse',
  altKey = false,
  { pointerId = 1, button = 0 } = {}
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    button,
    altKey,
  })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  Object.defineProperty(event, 'pointerId', { value: pointerId })
  Object.defineProperty(event, 'timeStamp', { value: clock })
  node.dispatchEvent(event)
  return event
}

function rightClick(node: Element) {
  const event = new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
  })
  node.dispatchEvent(event)
  return event
}

describe('DensityOffsetScrubber', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
      setTimeout(callback, 16)
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    for (const scrubber of attached.splice(0)) {
      scrubber.detach()
    }
    vi.useRealTimers()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('previews a sideways drag once a frame and saves it on release', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 480)
    pointer(node, 'pointermove', 450)
    expect(state.previews).toEqual([])

    vi.advanceTimersByTime(16)
    expect(state.previews).toEqual([-5000])

    pointer(node, 'pointermove', 437)
    pointer(node, 'pointerup', 437)
    expect(state.previews).toEqual([-5000, -6300])
    expect(state.commits).toEqual([-6300])
  })

  it('slows to the style page rate while Alt is held, from where the drag is', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520)
    pointer(node, 'pointermove', 540, 100, 'mouse', true)
    pointer(node, 'pointerup', 540, 100, 'mouse', true)
    expect(state.commits).toEqual([2100])
    expect(state.fines).toEqual([true])
    expect(state.pulls.at(-1)).toBe(0)
  })

  it('reports a press on the value that does not move as a tap', () => {
    const { node, moveHandle, state } = setup()
    pointer(node, 'pointerdown', 500, 100, 'touch')
    pointer(node, 'pointermove', 502, 101, 'touch')
    pointer(node, 'pointerup', 502, 101, 'touch')
    expect(state.taps).toEqual(['touch'])

    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 540)
    pointer(node, 'pointerup', 540)
    pointer(moveHandle, 'pointerdown', 500)
    pointer(node, 'pointerup', 500)
    expect(state.taps).toEqual(['touch'])
  })

  it('moves the chip when dragged by the move handle, in any direction, without touching the offset', () => {
    const { node, moveHandle, state } = setup(2000)
    pointer(moveHandle, 'pointerdown', 500, 300)
    pointer(node, 'pointermove', 540, 298)
    pointer(node, 'pointermove', 560, 200)
    pointer(node, 'pointerup', 560, 200)

    expect(state.moves).toEqual([
      [40, -2],
      [60, -100],
    ])
    expect(state.drops).toEqual([[60, -100]])
    expect(state.modes).toEqual(['move', null])
    expect(state.offset).toBe(2000)
    expect(state.commits).toEqual([])
  })

  it('syncs when dragged by the body, even straight up, and reports the pull', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 300)
    pointer(node, 'pointermove', 520, 200)
    pointer(node, 'pointerup', 520, 200)

    expect(state.modes).toEqual(['sync', null])
    expect(state.pulls).toEqual([20])
    expect(state.drops).toEqual([])
    expect(state.commits).toEqual([2000])
  })

  it('ignores a click that never moves past the drag threshold', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 502, 101)
    pointer(node, 'pointerup', 502, 101)
    expect(state.previews).toEqual([])
    expect(state.drops).toEqual([])
  })

  it('saves a drag that is still going when the chip goes away', () => {
    const { node, state, scrubber } = setup(1000)
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520)
    scrubber.detach()

    expect(state.offset).toBe(3000)
    expect(state.commits).toEqual([3000])
  })

  it('leaves presses and double-clicks on its buttons alone', () => {
    const { button, state } = setup(2500)
    pointer(button, 'pointerdown', 500)
    pointer(button, 'pointermove', 560)
    pointer(button, 'pointerup', 560)
    button.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, cancelable: true })
    )
    vi.advanceTimersByTime(600)
    expect(state.modes).toEqual([])
    expect(state.offset).toBe(2500)
    expect(state.menus).toBe(0)
  })

  it('resets the offset on double-click', () => {
    const { node, state } = setup(2500)
    node.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, cancelable: true })
    )
    expect(state.offset).toBe(0)
    expect(state.commits).toEqual([0])
  })

  it('opens the menu on right-click, and lets the browser menu show on a second one', () => {
    const { node, state } = setup()
    const rightClick = () => {
      const event = new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
      })
      node.dispatchEvent(event)
      return event
    }
    expect(rightClick().defaultPrevented).toBe(true)
    expect(state.menuOpen).toBe(true)

    expect(rightClick().defaultPrevented).toBe(false)
    expect(state.menuOpen).toBe(false)
    expect(state.menus).toBe(1)
  })

  it('does nothing when a press is held still and let go', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 300)
    vi.advanceTimersByTime(800)
    pointer(node, 'pointerup', 500, 300)
    expect(state.menus).toBe(0)
    expect(state.modes).toEqual([])
    expect(state.commits).toEqual([])
  })

  it('keeps a touch long press to itself: no browser menu, no chip menu, no tap', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 300, 'touch')
    clock += 600
    expect(rightClick(node).defaultPrevented).toBe(true)
    pointer(node, 'pointerup', 500, 300, 'touch')
    expect(state.menus).toBe(0)
    expect(state.taps).toEqual([])

    pointer(node, 'pointerdown', 500, 300, 'mouse', false, { button: 2 })
    expect(rightClick(node).defaultPrevented).toBe(true)
    expect(state.menus).toBe(1)
  })

  it('opens the menu on a pen barrel-button press', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 300, 'pen', false, { button: 2 })
    rightClick(node)
    expect(state.menus).toBe(1)
  })

  it('carries on a drag through a right-click', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520)
    expect(rightClick(node).defaultPrevented).toBe(true)
    pointer(node, 'pointerup', 520)
    expect(state.menus).toBe(0)
    expect(state.commits).toEqual([2000])
    expect(state.modes).toEqual(['sync', null])
  })

  it('lets the first pointer keep the drag when a second one touches down', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 100, 'touch', false, { pointerId: 1 })
    pointer(node, 'pointermove', 520, 100, 'touch', false, { pointerId: 1 })
    pointer(node, 'pointerdown', 600, 100, 'touch', false, { pointerId: 2 })
    pointer(node, 'pointerup', 600, 100, 'touch', false, { pointerId: 2 })
    pointer(node, 'pointerup', 530, 100, 'touch', false, { pointerId: 1 })
    expect(state.taps).toEqual([])
    expect(state.commits).toEqual([3000])
    expect(state.modes).toEqual(['sync', null])
  })

  it('saves the offset at the point the pointer lets go', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520)
    pointer(node, 'pointerup', 540)
    expect(state.commits).toEqual([4000])
  })

  it('keeps the offset shown when a sync drag is cancelled, and taps nothing', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 100, 'touch')
    pointer(node, 'pointermove', 520, 100, 'touch')
    vi.advanceTimersByTime(16)
    pointer(node, 'pointercancel', 520, 100, 'touch')
    expect(state.commits).toEqual([2000])
    expect(state.modes).toEqual(['sync', null])

    pointer(node, 'pointerdown', 500, 100, 'touch')
    pointer(node, 'pointercancel', 500, 100, 'touch')
    expect(state.taps).toEqual([])
  })

  it('puts the chip back when a move loses its pointer capture', () => {
    const { node, moveHandle, state } = setup()
    pointer(moveHandle, 'pointerdown', 500, 300)
    expect(state.grabs).toBe(1)
    pointer(node, 'pointermove', 540, 300)
    pointer(node, 'lostpointercapture', 540, 300)
    pointer(node, 'pointerup', 560, 300)
    expect(state.cancelledMoves).toBe(1)
    expect(state.drops).toEqual([])
    expect(state.modes).toEqual(['move', null])
  })

  it('does not reset the offset on a double-click of the move handle', () => {
    const { moveHandle, state } = setup(2500)
    moveHandle.dispatchEvent(
      new MouseEvent('dblclick', { bubbles: true, cancelable: true })
    )
    expect(state.offset).toBe(2500)
    expect(state.commits).toEqual([])
  })
})
