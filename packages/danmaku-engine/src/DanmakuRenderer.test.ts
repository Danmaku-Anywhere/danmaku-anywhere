// @vitest-environment jsdom
import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import { DanmakuRenderer, type DanmakuRenderProps } from './DanmakuRenderer'

/**
 * Drives the renderer from a fake video clock in jsdom, with animation frames
 * on fake timers and a stand-in for Web Animations, which jsdom lacks. Asserts which danmaku are on screen for a media time and an
 * offset, that a far offset shows danmaku the original placement never had on
 * screen, that nodes are released, that collapse pills carry the count at the
 * shown time, and that visibility and the occlusion mask reach the stage.
 */

interface FakeVideo {
  element: HTMLMediaElement
  time: number
  paused: boolean
}

function fakeVideo(): FakeVideo {
  const element = document.createElement('video')
  const state: FakeVideo = { element, time: 0, paused: true }
  Object.defineProperty(element, 'currentTime', { get: () => state.time })
  Object.defineProperty(element, 'paused', { get: () => state.paused })
  return state
}

function comment(time: number, text: string, mode = 1): CommentEntity {
  return { p: `${time},${mode},16777215,0`, m: text }
}

const COMMENTS = [
  comment(1, 'one'),
  comment(30, 'thirty'),
  comment(31, 'thirty-one'),
  comment(120, 'two minutes'),
  comment(32, 'pinned', 5),
]

class StubAnimation {
  currentTime: number | null = 0
  playbackRate = 1
  play() {}
  pause() {}
  cancel() {}
}

beforeAll(() => {
  Object.assign(Element.prototype, { animate: () => new StubAnimation() })
})

async function flush() {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve()
  }
}

function frames(count = 2) {
  vi.advanceTimersByTime(17 * count)
}

let video: FakeVideo
let parent: HTMLElement
let renderer: DanmakuRenderer
let rendered: DanmakuRenderProps[]
let released: string[]

function onScreen() {
  return danmakuNodes()
    .map((node) => node.textContent)
    .sort()
}

function danmakuNodes() {
  return Array.from(stage().children) as HTMLElement[]
}

function stage() {
  const timeline = renderer.timeline
  if (!timeline) {
    throw new Error('the renderer has no timeline')
  }
  return timeline.container.node
}

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'],
  })
  video = fakeVideo()
  parent = document.createElement('div')
  parent.style.width = '1000px'
  parent.style.height = '320px'
  document.body.appendChild(parent)
  rendered = []
  released = []
  renderer = new DanmakuRenderer((node, props) => {
    node.textContent = props.text
    rendered.push(props)
    return () => {
      released.push(props.text)
    }
  })
})

afterEach(() => {
  renderer.destroy()
  document.body.replaceChildren()
  vi.useRealTimers()
})

describe('DanmakuRenderer', () => {
  it('shows the danmaku on screen at the video time', () => {
    renderer.create(parent, video.element, COMMENTS)
    video.time = 33
    frames()

    expect(onScreen()).toEqual(['pinned', 'thirty', 'thirty-one'])
  })

  it('drops a comment with an unknown mode and still shows the rest', () => {
    renderer.create(parent, video.element, [
      comment(30, 'before'),
      comment(30.5, 'unknown', 99),
      comment(31, 'after'),
    ])
    video.time = 33
    frames()

    expect(onScreen()).toEqual(['after', 'before'])
  })

  it('shows danmaku from far earlier when the offset moves them late', async () => {
    renderer.create(parent, video.element, COMMENTS)
    video.time = 33
    frames()

    renderer.setOffset(-87_000)
    frames()
    await flush()

    expect(onScreen()).toEqual(['two minutes'])
    expect(released.sort()).toEqual(['pinned', 'thirty', 'thirty-one'])
  })

  it('applies an offset set through the config', () => {
    renderer.create(parent, video.element, COMMENTS, { offset: 29_000 })
    video.time = 31
    frames()

    expect(onScreen()).toEqual(['one'])
  })

  it('lays the danmaku out again when a top comment is set to scroll', () => {
    renderer.create(parent, video.element, COMMENTS)
    video.time = 33
    frames()
    const pinned = () =>
      rendered.filter((props) => props.text === 'pinned').map((p) => p.mode)

    renderer.updateConfig({
      specialComments: { top: 'scroll', bottom: 'scroll' },
    })
    frames()

    expect(pinned()).toEqual(['top', 'rtl'])
  })

  it('stacks top comments past the free rows only when overlap is allowed', async () => {
    const crowd = Array.from({ length: 40 }, (_, i) =>
      comment(32, `top ${i}`, 5)
    )
    renderer.create(parent, video.element, crowd)
    video.time = 33
    frames()
    const fitted = onScreen().length

    renderer.updateConfig({ allowOverlap: true })
    frames()
    await flush()

    expect(fitted).toBeLessThan(40)
    expect(onScreen()).toHaveLength(40)
  })

  it('gives a collapse pill the count at the shown time, also after seeking back', () => {
    const repeats = [10, 10.5, 11, 11.5, 12].map((time) => comment(time, 'lol'))
    renderer.create(parent, video.element, repeats, {
      collapse: {
        dedupe: { enabled: false, windowMs: 100, maxDedupe: 2 },
        pattern: {
          enabled: true,
          autoCollapse: true,
          minCount: 3,
          liveCount: true,
          pulse: false,
          patterns: [],
        },
        whiteList: [],
      },
    })
    video.time = 11.2
    frames()

    const pill = rendered.find((props) => props.collapse)
    expect(pill?.collapse?.store.getSnapshot().count).toBe(3)

    video.time = 12.5
    video.element.dispatchEvent(new Event('timeupdate'))
    expect(pill?.collapse?.store.getSnapshot().count).toBe(5)

    video.time = 11.2
    video.element.dispatchEvent(new Event('seeked'))
    expect(pill?.collapse?.store.getSnapshot().count).toBe(3)
  })

  it('keeps a hide across a destroy and create', () => {
    renderer.create(parent, video.element, COMMENTS)
    renderer.hide()
    renderer.destroy()
    renderer.create(parent, video.element, COMMENTS)
    video.time = 33
    frames()

    const visibility = () => danmakuNodes().map((n) => n.style.visibility)
    expect(visibility()).toEqual(['hidden', 'hidden', 'hidden'])

    renderer.updateConfig({ show: true })
    expect(visibility()).toEqual(['visible', 'visible', 'visible'])
  })

  it('places the occlusion mask for the danmaku area', () => {
    renderer.create(parent, video.element, COMMENTS, {
      area: { xStart: 20, xEnd: 80, yStart: 50, yEnd: 100 },
    })
    renderer.setOcclusionMaskUrl('data:image/png;base64,AAAA')

    expect(stage().style.maskSize).toMatch(/^166\.667?% 200%$/)
    expect(stage().style.maskPosition).toBe('50% 100%')

    renderer.setOcclusionMaskUrl(undefined)
    expect(stage().style.maskImage).toBe('none')
  })

  it('reports how many danmaku are laid out and on screen', () => {
    renderer.create(parent, video.element, COMMENTS)
    video.time = 33
    frames()

    expect(renderer.stats()).toEqual({ total: 5, dropped: 0, onScreen: 3 })
  })
})
