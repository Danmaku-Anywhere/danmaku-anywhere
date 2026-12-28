import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { RectObserver } from './RectObserver'

function setBox(node: HTMLElement, box: [number, number, number, number]) {
  const [left, top, width, height] = box
  node.getBoundingClientRect = () => new DOMRect(left, top, width, height)
}

function boxOf(rect: DOMRectReadOnly) {
  return [rect.x, rect.y, rect.width, rect.height]
}

describe('RectObserver', () => {
  let node: HTMLElement
  let observer: RectObserver
  let seen: number[][]

  beforeEach(() => {
    vi.useFakeTimers()
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      }
    )
    node = document.createElement('video')
    setBox(node, [200, 120, 640, 360])
    observer = new RectObserver(node)
    seen = []
    observer.onRectChange((rect) => seen.push(boxOf(rect)))
  })

  afterEach(() => {
    observer.cleanup()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('picks up a late move that fires no event, such as a CSS transform', () => {
    vi.advanceTimersByTime(5000)
    setBox(node, [0, 0, 1600, 900])
    vi.advanceTimersByTime(5000)

    expect(seen).toEqual([
      [200, 120, 640, 360],
      [0, 0, 1600, 900],
    ])
  })

  it('measures again as soon as fullscreen changes', () => {
    setBox(node, [0, 0, 1600, 900])
    document.dispatchEvent(new Event('fullscreenchange'))

    expect(observer.rect.width).toBe(1600)
    expect(seen.at(-1)).toEqual([0, 0, 1600, 900])
  })

  it('reports the new rect when the window resizes', () => {
    vi.advanceTimersByTime(5000)
    setBox(node, [100, 60, 800, 450])
    window.dispatchEvent(new Event('resize'))

    expect(seen.at(-1)).toEqual([100, 60, 800, 450])
  })

  it('reports an unchanged rect only once', () => {
    vi.advanceTimersByTime(5000)
    window.dispatchEvent(new Event('resize'))

    expect(seen).toEqual([[200, 120, 640, 360]])
  })

  it('uses the scroll of the window the node is in, not the opener', () => {
    vi.stubGlobal('scrollY', 900)
    window.dispatchEvent(new Event('scroll'))
    expect(seen.at(-1)).toEqual([200, 1020, 640, 360])

    const frame = document.createElement('iframe')
    document.body.appendChild(frame)
    const pipWindow = frame.contentWindow
    if (!pipWindow) {
      throw new Error('the frame has no window')
    }
    Object.defineProperty(pipWindow, 'scrollY', { value: 5 })
    pipWindow.document.body.appendChild(node)
    vi.advanceTimersByTime(1000)
    frame.remove()

    expect(seen.at(-1)).toEqual([200, 125, 640, 360])
  })

  it('stops checking after cleanup', () => {
    observer.cleanup()
    setBox(node, [0, 0, 1600, 900])
    vi.advanceTimersByTime(5000)
    document.dispatchEvent(new Event('fullscreenchange'))

    expect(observer.rect.width).toBe(640)
  })
})
