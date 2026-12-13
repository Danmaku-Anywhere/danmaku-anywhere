import type { Manager } from '@mr-quin/danmu'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Decision } from '../collapse/types'
import { type DanmakuOptions, DEFAULT_DANMAKU_OPTIONS } from '../options'
import type { ParsedComment } from '../parser'
import { type BindContext, bindVideo } from './bindVideo'

/**
 * After a seek on a paused video, danmaku at the new time render and then hold
 * still: the refreeze waits for danmu's next render tick and for each danmaku
 * it created to start moving or leave. Drives the plugin with a fake video and
 * a fake danmu manager whose render ticks and danmaku the test controls.
 * Also checks that a collapse head pill lives until its group closes, whether
 * its count is live or static.
 */

type Hook = (value: unknown) => void

function fakeManager() {
  const state = {
    frozen: true,
    playing: false,
    accepts: true,
    pushes: 0,
    flexibleDurations: [] as number[],
    plugins: [] as Record<string, unknown>[],
    freeze: vi.fn(() => {
      state.frozen = true
    }),
    unfreeze: () => {
      state.frozen = false
      state.playing = true
    },
    isFreeze: () => state.frozen,
    isPlaying: () => state.playing,
    startPlaying: () => {
      state.playing = true
    },
    stopPlaying: () => {
      state.playing = false
    },
    clears: 0,
    clear: () => {
      state.clears++
    },
    progresses: [] as number[],
    unshift: (_: unknown, options?: { progress?: number }) => {
      if (state.accepts) {
        state.pushes++
        state.progresses.push(options?.progress ?? 0)
      }
      return state.accepts
    },
    pushFlexibleDanmaku: (_: unknown, options: { duration: number }) => {
      state.flexibleDurations.push(options.duration)
      return true
    },
    use: (plugin: Record<string, unknown>) => {
      state.plugins.push(plugin)
      return plugin
    },
    trackCount: 4,
  }
  return state
}

function comment(time: number): ParsedComment {
  return {
    time,
    mode: 'rtl',
    text: `at ${time}`,
    color: '#ffffff',
    style: {},
  } as unknown as ParsedComment
}

function context(count: number): BindContext {
  return {
    decisions: Array.from(
      { length: count },
      () => ({ kind: 'normal' }) as Decision
    ),
    bumpEvents: [],
    bumpsByHead: new Map(),
    heads: [],
    onHeadEmit: () => null,
    onSetCount: () => undefined,
  }
}

function fakeVideo(paused: boolean) {
  return Object.assign(new EventTarget(), { paused, currentTime: 0 })
}

const FRAME_MS = 16

describe('bindVideo after a seek on a paused video', () => {
  let manager: ReturnType<typeof fakeManager>
  let video: ReturnType<typeof fakeVideo>
  let config: DanmakuOptions

  function bind(comments: ParsedComment[], paused = true) {
    video = fakeVideo(paused)
    manager = fakeManager()
    bindVideo(
      video as unknown as HTMLMediaElement,
      comments,
      () => config,
      context(comments.length)
    )(manager as unknown as Manager<ParsedComment>)
  }

  function emit(name: string, value?: unknown) {
    const plugin = manager.plugins.find((p) => name in p)
    if (!plugin) {
      throw new Error(`No plugin handles ${name}`)
    }
    ;(plugin[name] as Hook)(value)
  }

  // danmu's render tick takes danmaku from its stash and puts them on screen.
  function renderTick(count: number) {
    emit('render', 'facile')
    const danmaku = Array.from({ length: count }, (_, id) => ({ id }))
    for (const each of danmaku) {
      emit('$createNode', each)
    }
    return danmaku
  }

  function seekTo(time: number) {
    video.currentTime = time
    video.dispatchEvent(new Event('seeking'))
  }

  beforeEach(() => {
    config = DEFAULT_DANMAKU_OPTIONS
    vi.useFakeTimers()
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { visibilityState: 'visible' })
    )
    vi.stubGlobal('requestAnimationFrame', (callback: () => void) => {
      return setTimeout(callback, FRAME_MS)
    })
    vi.stubGlobal('cancelAnimationFrame', (id: number) => {
      clearTimeout(id)
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps comments that start moving more than 200 ms after the seek', () => {
    bind([comment(9), comment(9.5)])
    seekTo(10)
    expect(manager.pushes).toBe(2)

    vi.advanceTimersByTime(600)
    expect(manager.freeze).not.toHaveBeenCalled()

    const [first, second] = renderTick(2)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).not.toHaveBeenCalled()

    emit('$beforeMove', first)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).not.toHaveBeenCalled()

    emit('$beforeMove', second)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('freezes right after the first batch on a video with more comments than tracks', () => {
    bind(Array.from({ length: 12 }, (_, index) => comment(9 + index / 100)))
    seekTo(10)
    expect(manager.pushes).toBe(12)

    const onScreen = renderTick(4)
    for (const danmaku of onScreen) {
      emit('$beforeMove', danmaku)
    }
    vi.advanceTimersByTime(2 * FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('stops waiting for a danmaku danmu puts back in its stash', () => {
    bind([comment(9)])
    seekTo(10)

    const [danmaku] = renderTick(1)
    emit('$removeNode', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('stops waiting for a destroyed danmaku', () => {
    bind([comment(9)])
    seekTo(10)

    const [danmaku] = renderTick(1)
    emit('$destroyed', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('does not count danmaku from before the seek', () => {
    bind([comment(9)])
    const earlier = { id: 'earlier' }
    emit('$createNode', earlier)
    seekTo(10)

    const [danmaku] = renderTick(1)
    emit('$destroyed', earlier)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).not.toHaveBeenCalled()

    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('counts each danmaku once', () => {
    bind([comment(9), comment(9.5)])
    seekTo(10)

    const [first] = renderTick(2)
    emit('$beforeMove', first)
    emit('$destroyed', first)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).not.toHaveBeenCalled()
  })

  it('freezes on the next frame when the seek pushed nothing', () => {
    bind([comment(30)])
    seekTo(10)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('does not wait for a push the library refused', () => {
    bind([comment(9)])
    manager.accepts = false
    seekTo(10)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('still freezes when danmu never renders the push', () => {
    bind([comment(9)])
    seekTo(10)

    vi.advanceTimersByTime(1999)
    expect(manager.freeze).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1 + FRAME_MS)
    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('does not count danmaku from an earlier seek against the next seek', () => {
    bind([comment(9), comment(9.5), comment(11), comment(11.5)])
    seekTo(10)
    const earlier = renderTick(2)
    seekTo(12)

    const [first, second] = renderTick(2)
    for (const danmaku of earlier) {
      emit('$destroyed', danmaku)
    }
    emit('$beforeMove', first)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).not.toHaveBeenCalled()

    emit('$beforeMove', second)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('drops the time limit of an earlier seek when another seek starts', () => {
    bind([comment(9), comment(11)])
    seekTo(10)
    vi.advanceTimersByTime(1500)
    seekTo(12)

    const [danmaku] = renderTick(1)
    vi.advanceTimersByTime(600)
    expect(manager.freeze).not.toHaveBeenCalled()

    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('still freezes for a stall that began before another seek', () => {
    bind([comment(9), comment(11)], false)
    seekTo(10)
    video.dispatchEvent(new Event('waiting'))
    seekTo(12)

    const [danmaku] = renderTick(1)
    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('does not freeze a video that is playing again by the time danmaku move', () => {
    bind([comment(9)])
    seekTo(10)
    video.paused = false

    const [danmaku] = renderTick(1)
    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).not.toHaveBeenCalled()
  })

  it('freezes after the settle when a playing video started buffering during it', () => {
    bind([comment(9)], false)
    seekTo(10)
    video.dispatchEvent(new Event('waiting'))
    expect(manager.freeze).not.toHaveBeenCalled()

    const [danmaku] = renderTick(1)
    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
  })

  it('does not freeze when playback resumed before the settle ended', () => {
    bind([comment(9)], false)
    seekTo(10)
    video.dispatchEvent(new Event('waiting'))
    video.dispatchEvent(new Event('play'))

    const [danmaku] = renderTick(1)
    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).not.toHaveBeenCalled()
  })

  it('shows the comments at the new offset when the offset changes on a paused video', () => {
    bind([comment(20)])
    seekTo(10)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.pushes).toBe(0)

    config = { ...DEFAULT_DANMAKU_OPTIONS, offset: -10000 }
    emit('updateOptions')
    expect(manager.pushes).toBe(1)
    expect(manager.frozen).toBe(false)

    renderTick(0)
    vi.advanceTimersByTime(FRAME_MS)
    expect(manager.frozen).toBe(true)
  })

  it('brings back every comment still crossing the screen after a seek, where it would be', () => {
    bind([comment(9), comment(12), comment(17)])
    seekTo(20)
    expect(manager.progresses).toEqual([0.8, 0.3])
  })

  it('scales the run with the speed setting', () => {
    config = { ...DEFAULT_DANMAKU_OPTIONS, speed: 2 }
    bind([comment(14), comment(17)])
    seekTo(20)
    expect(manager.progresses).toEqual([0.6])
  })

  it('keeps the screen when other options change under a non-zero offset', () => {
    config = { ...DEFAULT_DANMAKU_OPTIONS, offset: 5000 }
    bind([comment(20)])
    emit('updateOptions')
    expect(manager.clears).toBe(0)
  })

  it('stops danmu playing as well when the video was paused during the settle', () => {
    bind([comment(9)])
    seekTo(10)
    video.dispatchEvent(new Event('waiting'))
    expect(manager.freeze).not.toHaveBeenCalled()

    const [danmaku] = renderTick(1)
    emit('$beforeMove', danmaku)
    vi.advanceTimersByTime(FRAME_MS)

    expect(manager.freeze).toHaveBeenCalledTimes(1)
    expect(manager.isPlaying()).toBe(false)
  })
})

describe('bindVideo head pill lifetime', () => {
  function bindHead(liveCount: boolean) {
    const video = fakeVideo(false)
    const manager = fakeManager()
    const head = comment(10)
    const decision: Decision = {
      kind: 'head',
      label: head.text,
      pulse: false,
      auto: true,
      finalCount: 3,
      endTime: 12,
    }
    const ctx: BindContext = {
      decisions: [decision],
      bumpEvents: [],
      bumpsByHead: new Map(),
      heads: [0],
      onHeadEmit: () => ({
        label: head.text,
        pulse: false,
        store: {
          subscribe: () => () => undefined,
          getSnapshot: () => ({ count: 1 }),
          setCount: () => undefined,
        },
        headIndex: 0,
      }),
      onSetCount: () => undefined,
    }
    const config = {
      ...DEFAULT_DANMAKU_OPTIONS,
      collapse: {
        ...DEFAULT_DANMAKU_OPTIONS.collapse,
        pattern: { ...DEFAULT_DANMAKU_OPTIONS.collapse.pattern, liveCount },
      },
    }
    bindVideo(
      video as unknown as HTMLMediaElement,
      [head],
      () => config,
      ctx
    )(manager as unknown as Manager<ParsedComment>)
    video.currentTime = 10.5
    video.dispatchEvent(new Event('timeupdate'))
    return manager.flexibleDurations
  }

  beforeEach(() => {
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { visibilityState: 'visible' })
    )
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('a live-count pill lasts until its group closes', () => {
    expect(bindHead(true)).toEqual([750])
  })

  it('a static-count pill lasts until its group closes too', () => {
    expect(bindHead(false)).toEqual([750])
  })
})
