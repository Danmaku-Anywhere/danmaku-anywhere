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
    closes: 0,
    time: 60,
    playing: false,
  }
  const strip = new AlignmentStrip(
    parent,
    {
      getOffset: () => state.offset,
      getCurrentTime: () => state.time,
      isPlaying: () => state.playing,
      preview: (offset) => {
        state.offset = offset
        state.previews.push(offset)
      },
      commit: (offset) => {
        state.commits.push(offset)
      },
      close: () => {
        state.closes += 1
      },
    },
    {
      title: 'title',
      done: 'done',
      earlier: 'earlier',
      later: 'later',
      reset: 'reset',
      wholeVideo: 'whole',
      before: (time) => `${time} before`,
      after: (time) => `${time} after`,
      formatOffset: (ms) => `${ms}`,
    }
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

function find(node: HTMLElement, testId: string) {
  const el = node.querySelector<HTMLElement>(`[data-testid="${testId}"]`)
  if (!el) {
    throw new Error(`no ${testId}`)
  }
  return el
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

  it('shifts the danmaku by the video time dragged across the 20 seconds it shows', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointermove', 160)
    pointer(node, 'pointerup', 160)
    expect(state.previews).toEqual([2000])
    expect(state.commits).toEqual([2000])
  })

  it('shifts the danmaku at the whole video scale once zoomed out', () => {
    const { node, state } = setup()
    const zoom = find(node, 'danmaku-alignment-strip-zoom')
    expect(zoom.textContent).toBe('20s')
    zoom.click()
    expect(zoom.textContent).toBe('whole')
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointermove', 130)
    pointer(node, 'pointerup', 130)
    expect(state.commits).toEqual([6000])
  })

  it('says how much of the video lies outside the zoomed view', () => {
    const { node } = setup()
    const edges = node.querySelectorAll('.da-alignment-strip-edge')
    expect([...edges].map((edge) => edge.textContent)).toEqual([
      '0:50 before',
      '0:50 after',
    ])
  })

  it('follows the video while it plays', async () => {
    const { node, strip, state } = setup()
    state.playing = true
    state.time = 65
    strip.updateProgress(60)
    await new Promise((resolve) => setTimeout(resolve, 40))
    const start = node.querySelector('.da-alignment-strip-edge-start')
    expect(start?.textContent).toBe('0:55 before')
  })

  it('shifts the danmaku with a sideways trackpad swipe, saved once it stops', async () => {
    const { node, state } = setup()
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve, 40))
    expect(state.offset).toBe(2000)
    expect(state.commits).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(state.commits).toEqual([2000])
  })

  it('zooms out on a scroll down and back in on a scroll up', () => {
    const { node, state } = setup()
    const zoom = find(node, 'danmaku-alignment-strip-zoom')
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 347, bubbles: true }))
    expect(zoom.textContent).toBe('40s')
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: -347, bubbles: true }))
    expect(zoom.textContent).toBe('20s')
    expect(state.previews).toEqual([])
  })

  it('stops zooming out at the whole video', () => {
    const { node } = setup()
    const zoom = find(node, 'danmaku-alignment-strip-zoom')
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 5000, bubbles: true }))
    expect(zoom.textContent).toBe('whole')
  })

  it('resets the offset to zero', () => {
    const { node, state } = setup()
    state.offset = 2500
    find(node, 'danmaku-alignment-strip-reset').click()
    expect(state.commits).toEqual([0])
  })

  it('nudges the danmaku half a second with the buttons', () => {
    const { node, state } = setup()
    find(node, 'danmaku-alignment-strip-later').click()
    find(node, 'danmaku-alignment-strip-later').click()
    find(node, 'danmaku-alignment-strip-earlier').click()
    expect(state.previews).toEqual([500, 1000, 500])
    expect(state.commits).toEqual([500, 1000, 500])
  })

  it('nudges the danmaku with the arrow keys, a second at a time with Shift', () => {
    const { state } = setup()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowLeft', shiftKey: true })
    )
    expect(state.commits).toEqual([100, -900])
  })

  it('ignores a second finger while one is dragging', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100, 1)
    pointer(node, 'pointermove', 120, 1)
    pointer(node, 'pointerdown', 300, 2)
    pointer(node, 'pointerup', 300, 2)
    pointer(node, 'pointerup', 120, 1)
    expect(state.commits).toEqual([670])
  })

  it('does not start a drag from the Done button, which closes it', () => {
    const { node, state } = setup()
    const done = find(node, 'danmaku-alignment-strip-done')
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
    expect(state.commits).toEqual([-330])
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
})
