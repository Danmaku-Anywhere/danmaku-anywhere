import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DensityOffsetScrubber } from '@/content/player/densityPlot/DensityOffsetScrubber'

const WIDTH = 1000
const DURATION = 100
const attached: DensityOffsetScrubber[] = []

function setup(initialOffset = 0, burst: number | null = null) {
  const node = document.createElement('div')
  const moveHandle = document.createElement('span')
  node.appendChild(moveHandle)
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
    exits: 0,
  }
  const scrubber = new DensityOffsetScrubber({
    node,
    width: () => WIDTH,
    duration: () => DURATION,
    getOffset: () => state.offset,
    snap: (offset, free) => (free ? offset : Math.round(offset / 1000) * 1000),
    nearestBurst: () => burst,
    preview: (offset) => {
      state.offset = offset
      state.previews.push(offset)
    },
    commit: (offset) => {
      state.commits.push(offset)
    },
    isMoveHandle: (target) => target === moveHandle,
    setDragging: (mode) => {
      state.modes.push(mode)
    },
    pull: (dx) => {
      state.pulls.push(dx)
    },
    moveChip: (x, y) => {
      state.moves.push([x, y])
    },
    dropChip: (x, y) => {
      state.drops.push([x, y])
    },
    exit: () => {
      state.exits++
      scrubber.detach()
    },
  })
  scrubber.setKeyboard(true)
  attached.push(scrubber)
  return { node, moveHandle, state, scrubber }
}

function pointer(
  node: Element,
  type: string,
  clientX: number,
  clientY = 100,
  altKey = false
) {
  node.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
      altKey,
      button: 0,
    })
  )
}

function key(name: string, init: KeyboardEventInit = {}) {
  window.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, cancelable: true, ...init })
  )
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

  it('previews a sideways drag once a frame, snapped, and saves it on release', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 480)
    pointer(node, 'pointermove', 452)
    expect(state.previews).toEqual([])

    vi.advanceTimersByTime(16)
    expect(state.previews).toEqual([-5000])

    pointer(node, 'pointermove', 437, 100, true)
    pointer(node, 'pointerup', 437)
    expect(state.previews).toEqual([-5000, -6300])
    expect(state.commits).toEqual([-6300])
  })

  it('moves the chip when dragged by the move handle, in any direction, without touching the offset', () => {
    const { node, moveHandle, state } = setup(2000)
    pointer(moveHandle, 'pointerdown', 500, 300)
    pointer(node, 'pointermove', 540, 298)
    pointer(node, 'pointermove', 560, 200)
    pointer(node, 'pointerup', 560, 200)

    expect(state.moves).toEqual([
      [540, 298],
      [560, 200],
    ])
    expect(state.drops).toEqual([[560, 200]])
    expect(state.modes).toEqual(['move', null])
    expect(state.offset).toBe(2000)
    expect(state.commits).toEqual([])
  })

  it('syncs when dragged by the body, even straight up, and reports the pull', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500, 300)
    pointer(node, 'pointermove', 520, 200)
    pointer(node, 'pointerup', 520, 200, true)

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

  it('saves a drag that is still going when Esc closes adjust mode', () => {
    const { node, state } = setup(1000)
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520, 100, true)
    key('Escape')

    expect(state.exits).toBe(1)
    expect(state.offset).toBe(3000)
    expect(state.commits).toEqual([3000])
  })

  it('steps with the arrow keys and saves once they settle', () => {
    const { state } = setup()
    key('ArrowRight', { shiftKey: true })
    key('ArrowRight')
    key('ArrowLeft', { altKey: true })
    expect(state.offset).toBe(109)
    expect(state.commits).toEqual([])

    vi.advanceTimersByTime(400)
    expect(state.commits).toEqual([109])
  })

  it('S moves the nearest burst onto the playhead', () => {
    const { state } = setup(0, 6000)
    key('s')
    vi.advanceTimersByTime(400)
    expect(state.commits).toEqual([6000])
  })

  it('leaves keys to the page when not pinned', () => {
    const { state, scrubber } = setup()
    scrubber.setKeyboard(false)
    key('ArrowRight')
    expect(state.offset).toBe(0)
  })

  it('scrolling up moves the danmaku later, down earlier', () => {
    const { node, state } = setup()
    node.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -100, cancelable: true })
    )
    node.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -100, cancelable: true })
    )
    node.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 100, cancelable: true })
    )
    expect(state.offset).toBe(10)
  })
})
