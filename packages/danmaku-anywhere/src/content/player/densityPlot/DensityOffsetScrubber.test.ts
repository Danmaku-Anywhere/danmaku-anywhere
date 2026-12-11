import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DensityOffsetScrubber } from '@/content/player/densityPlot/DensityOffsetScrubber'

const WIDTH = 1000
const DURATION = 100
const attached: DensityOffsetScrubber[] = []

function setup(initialOffset = 0) {
  const node = document.createElementNS(
    'http://www.w3.org/2000/svg',
    'svg'
  ) as SVGSVGElement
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
    exits: 0,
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
    setDragging: () => undefined,
    exit: () => {
      state.exits++
      scrubber.detach()
    },
  })
  attached.push(scrubber)
  return { node, state, scrubber }
}

function pointer(node: Element, type: string, clientX: number) {
  node.dispatchEvent(
    new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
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

  it('previews a drag once a frame and saves it on release', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 480)
    pointer(node, 'pointermove', 450)
    expect(state.previews).toEqual([])

    vi.advanceTimersByTime(16)
    expect(state.previews).toEqual([-5000])

    pointer(node, 'pointermove', 440)
    pointer(node, 'pointerup', 440)
    expect(state.previews).toEqual([-5000, -6000])
    expect(state.commits).toEqual([-6000])
  })

  it('saves a drag that is still going when Esc closes adjust mode', () => {
    const { node, state } = setup(1000)
    pointer(node, 'pointerdown', 500)
    pointer(node, 'pointermove', 520)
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

  it('stops listening once detached', () => {
    const { state, scrubber } = setup()
    scrubber.detach()
    key('ArrowRight')
    expect(state.offset).toBe(0)
  })
})
