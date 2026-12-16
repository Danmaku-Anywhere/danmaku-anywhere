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
      reset: 'reset',
      resetHint: 'double-click to reset',
      zoomIn: 'zoom in',
      zoomOut: 'zoom out',
      zoomToggle: 'zoom toggle',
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

function key(
  type: 'keydown' | 'keyup',
  name: string,
  init: KeyboardEventInit = {}
) {
  window.dispatchEvent(new KeyboardEvent(type, { key: name, ...init }))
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
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    })
  })

  afterEach(() => {
    vi.useRealTimers()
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

  it('follows the video while it plays', () => {
    const { node, strip, state } = setup()
    state.playing = true
    state.time = 65
    strip.updateProgress(60)
    vi.advanceTimersByTime(40)
    const start = node.querySelector('.da-alignment-strip-edge-start')
    expect(start?.textContent).toBe('0:55 before')
  })

  it('shifts the danmaku with a sideways trackpad swipe, saved once it stops', () => {
    const { node, state } = setup()
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    vi.advanceTimersByTime(40)
    expect(state.offset).toBe(2000)
    expect(state.commits).toEqual([])
    vi.advanceTimersByTime(300)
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

  it('keeps the moment under the pointer in place while zooming', () => {
    const { node } = setup()
    node.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -347, clientX: 450, bubbles: true })
    )
    expect(find(node, 'danmaku-alignment-strip-zoom').textContent).toBe('10s')
    const edges = node.querySelectorAll('.da-alignment-strip-edge')
    expect([...edges].map((edge) => edge.textContent)).toEqual([
      '0:58 before',
      '0:53 after',
    ])
  })

  it('zooms toward the pointer even when that leaves the playhead off screen', () => {
    const { node, strip, state } = setup()
    node.dispatchEvent(
      new WheelEvent('wheel', { deltaY: -2000, clientX: 570, bubbles: true })
    )
    expect(find(node, 'danmaku-alignment-strip-zoom').textContent).toBe('5s')
    const edges = node.querySelectorAll('.da-alignment-strip-edge')
    expect([...edges].map((edge) => edge.textContent)).toEqual([
      '1:04 before',
      '0:51 after',
    ])
    const playhead = node.querySelector<HTMLElement>(
      '.da-alignment-strip-playhead'
    )
    expect(playhead?.hidden).toBe(true)
    state.playing = true
    strip.updateProgress(60)
    vi.advanceTimersByTime(40)
    expect(edges[0].textContent).toBe('1:00 before')
    expect(playhead?.hidden).toBe(false)
  })

  it('steps through the zoom levels with the buttons', () => {
    const { node } = setup()
    const label = find(node, 'danmaku-alignment-strip-zoom')
    const zoomIn = find(node, 'danmaku-alignment-strip-zoom-in')
    const zoomOut = find(node, 'danmaku-alignment-strip-zoom-out')
    const seen = [label.textContent]
    for (const button of [zoomIn, zoomIn, zoomOut, zoomOut, zoomOut]) {
      button.click()
      seen.push(label.textContent)
    }
    expect(seen).toEqual(['20s', '10s', '5s', '10s', '20s', '1:00'])
    zoomOut.click()
    expect(label.textContent).toBe('whole')
    expect(zoomOut.hasAttribute('disabled')).toBe(true)
  })

  it('stops zooming out at the whole video', () => {
    const { node } = setup()
    const zoom = find(node, 'danmaku-alignment-strip-zoom')
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 5000, bubbles: true }))
    expect(zoom.textContent).toBe('whole')
    expect(
      node.querySelectorAll('.da-alignment-strip-edge-shown')
    ).toHaveLength(0)
  })

  it('resets the offset to zero with the reset button', () => {
    const { node, state } = setup()
    state.offset = 2500
    find(node, 'danmaku-alignment-strip-reset').click()
    expect(state.commits).toEqual([0])
  })

  it('resets the offset on a double tap of the value, not a single one', () => {
    const { node, state } = setup()
    state.offset = 2500
    const value = find(node, 'danmaku-alignment-strip-value')
    value.click()
    vi.advanceTimersByTime(400)
    value.click()
    expect(state.commits).toEqual([])
    value.click()
    expect(state.commits).toEqual([0])
  })

  it('nudges the danmaku with the arrow keys, a second at a time with Shift', () => {
    const { state } = setup()
    key('keydown', 'ArrowRight')
    key('keyup', 'ArrowRight')
    key('keydown', 'ArrowLeft', { shiftKey: true })
    key('keyup', 'ArrowLeft')
    expect(state.commits).toEqual([100, -900])
  })

  it('saves a held arrow key once, when it goes up', () => {
    const { state } = setup()
    for (let i = 0; i < 5; i++) {
      key('keydown', 'ArrowRight', { repeat: i > 0 })
      vi.advanceTimersByTime(30)
    }
    expect(state.offset).toBe(500)
    expect(state.commits).toEqual([])
    key('keyup', 'ArrowRight')
    expect(state.commits).toEqual([500])
  })

  it('saves arrow key presses once they pause', () => {
    const { state } = setup()
    key('keydown', 'ArrowRight')
    key('keydown', 'ArrowRight')
    vi.advanceTimersByTime(600)
    expect(state.commits).toEqual([200])
  })

  it('takes arrow keys and reset while a sideways swipe settles', () => {
    const { node, state } = setup()
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    key('keydown', 'ArrowRight')
    key('keyup', 'ArrowRight')
    expect(state.commits).toEqual([1000, 1100])
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    find(node, 'danmaku-alignment-strip-reset').click()
    expect(state.commits).toEqual([1000, 1100, 2100, 0])
  })

  it('ends a sideways swipe before a zoom button changes the scale', () => {
    const { node, state } = setup()
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    find(node, 'danmaku-alignment-strip-zoom-out').click()
    expect(state.commits).toEqual([1000])
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -1, bubbles: true }))
    vi.advanceTimersByTime(300)
    expect(state.commits).toEqual([1000, 1100])
  })

  it('turns a drag into a pinch zoom when a second finger lands, undoing the shift', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 120, 1)
    pointer(node, 'pointermove', 180, 1)
    pointer(node, 'pointerdown', 300, 2)
    expect(state.offset).toBe(0)
    pointer(node, 'pointermove', 420, 2)
    expect(find(node, 'danmaku-alignment-strip-zoom').textContent).toBe('10s')
    pointer(node, 'pointerup', 420, 2)
    pointer(node, 'pointerup', 180, 1)
    expect(state.commits).toEqual([])
  })

  it('saves a sideways swipe once when the strip closes during it', () => {
    const { node, state } = setup()
    node.dispatchEvent(new WheelEvent('wheel', { deltaX: -30, bubbles: true }))
    vi.advanceTimersByTime(40)
    find(node, 'danmaku-alignment-strip-done').click()
    vi.advanceTimersByTime(300)
    expect(state.commits).toEqual([1000])
  })

  it('resets right after a scroll zoom', () => {
    const { node, state } = setup()
    state.offset = 2500
    node.dispatchEvent(new WheelEvent('wheel', { deltaY: 100, bubbles: true }))
    find(node, 'danmaku-alignment-strip-reset').click()
    expect(state.commits).toEqual([0])
  })

  it('leaves arrow keys alone with a modifier or in a text field', () => {
    const { state } = setup()
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', altKey: true })
    )
    const input = document.createElement('input')
    document.body.appendChild(input)
    input.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })
    )
    expect(state.commits).toEqual([])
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

describe('AlignmentStrip with motion', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(WIDTH)
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    document.body.replaceChildren()
  })

  it('drags at the zoomed scale while the opening zoom is still running', () => {
    const { node, state } = setup()
    pointer(node, 'pointerdown', 100)
    pointer(node, 'pointermove', 160)
    pointer(node, 'pointerup', 160)
    expect(state.commits).toEqual([2000])
  })

  it('zooms in from the whole video on its own once opened', () => {
    const { node } = setup()
    const zoom = find(node, 'danmaku-alignment-strip-zoom')
    expect(zoom.textContent).toBe('whole')
    vi.advanceTimersByTime(800)
    expect(zoom.textContent).toBe('20s')
  })
})
