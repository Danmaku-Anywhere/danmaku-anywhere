import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AlignmentStrip } from '@/content/player/densityPlot/AlignmentStrip'

const WIDTH = 600
const DATA = Array.from({ length: 120 }, (_, i) => ({
  time: i + 0.5,
  value: i === 30 ? 1 : 0.1,
}))

function setup() {
  const parent = document.createElement('div')
  document.body.appendChild(parent)
  const state = {
    offset: 0,
    previews: [] as number[],
    commits: [] as number[],
    drags: [] as string[],
    closes: 0,
  }
  const strip = new AlignmentStrip(
    parent,
    {
      getOffset: () => state.offset,
      preview: (offset) => {
        state.offset = offset
        state.previews.push(offset)
      },
      commit: (offset) => {
        state.commits.push(offset)
      },
      beginDrag: () => {
        state.drags.push('begin')
      },
      endDrag: (offset) => {
        state.drags.push(`end ${offset}`)
      },
      close: () => {
        state.closes += 1
      },
    },
    { title: 'title', done: 'done', formatOffset: (ms) => `${ms}` }
  )
  strip.open(64, DATA, 120, 60)
  const node = parent.querySelector<HTMLElement>('.da-alignment-strip')
  if (!node) {
    throw new Error('the strip did not open')
  }
  Object.assign(node, {
    setPointerCapture: () => undefined,
    releasePointerCapture: () => undefined,
    hasPointerCapture: () => true,
  })
  return { parent, node, strip, state }
}

function pointer(
  target: EventTarget,
  type: string,
  clientX: number,
  pointerId = 1
) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    clientX,
    button: 0,
  })
  Object.defineProperty(event, 'pointerId', { value: pointerId })
  target.dispatchEvent(event)
}

describe('AlignmentStrip', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(WIDTH)
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) =>
      setTimeout(callback, 16)
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('shifts the danmaku by the video time dragged across the minute it shows', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointermove', 160)
    pointer(node, 'pointerup', 160)
    expect(state.previews).toEqual([6000])
    expect(state.commits).toEqual([6000])
    expect(state.drags).toEqual(['begin', 'end 6000'])
  })

  it('ignores a second finger while one is dragging', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100, 1)
    pointer(node, 'pointermove', 120, 1)
    pointer(node, 'pointerdown', 300, 2)
    pointer(node, 'pointerup', 300, 2)
    pointer(node, 'pointerup', 120, 1)
    expect(state.commits).toEqual([2000])
  })

  it('does not start a drag from the Done button, which closes it', () => {
    const { node, state } = setup()
    const done = node.querySelector('button')
    if (!done) {
      throw new Error('no Done button')
    }
    pointer(done, 'pointerdown', 500)
    pointer(node, 'pointermove', 100)
    done.click()
    expect(state.previews).toEqual([])
    expect(state.closes).toBe(1)
    expect(node.isConnected).toBe(false)
  })

  it('saves a drag in progress when Esc closes it', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointermove', 90)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(state.commits).toEqual([-1000])
    expect(node.isConnected).toBe(false)
  })

  it('closes on a press outside it, not inside', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointerup', 100)
    expect(state.closes).toBe(0)
    pointer(document.body, 'pointerdown', 10)
    expect(state.closes).toBe(1)
    expect(node.isConnected).toBe(false)
  })

  it('draws the dashed original curve only while the danmaku are shifted', () => {
    const { node, strip, state } = setup()
    const ghost = node.querySelector<SVGPathElement>(
      '.da-alignment-strip-ghost'
    )
    expect(ghost?.style.display).toBe('none')
    state.offset = 2000
    strip.render()
    expect(ghost?.style.display).toBe('')
  })

  it('marks the burst with a line down to the ruler', () => {
    const { node } = setup()
    const links = node.querySelector('.da-alignment-strip-links')
    expect(links?.getAttribute('d')).toBe('M305,0V50')
  })
})
