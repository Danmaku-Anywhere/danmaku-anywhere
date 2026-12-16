import type { Season } from '@danmaku-anywhere/danmaku-model'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from '@/common/components/Toast/toastStore'

import '@/common/localization/i18n'

import type { GenericEpisode } from '@danmaku-anywhere/danmaku-model'
import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import { capabilitiesFromManifest } from '@/common/providers/sourceCapabilities'
import { queryClient as sharedQueryClient } from '@/common/queries/queryClient'
import {
  type ChosenMountResult,
  useLoadDanmaku,
} from '@/content/controller/common/hooks/useLoadDanmaku'
import { useUnmountDanmaku } from '@/content/controller/common/hooks/useUnmountDanmaku'
import { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'
import { ObserverFactory } from '@/content/controller/danmaku/integration/observers/ObserverFactory'
import type { RawMedia } from '@/content/controller/danmaku/integration/parsing/TitleParser'
import {
  type StageRecord,
  useMatchingTrace,
} from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { PopupTab, usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { useIntegrationPolicy } from './useIntegrationPolicy'

/**
 * Automatic matching runs once per episode the observer reports. When the
 * observer is replaced, the video is replaced or goes away, a newer episode
 * arrives, or the integration unmounts, work still in flight for the earlier
 * episode must not mount, stay mounted in the player, change the store, open
 * or continue the selector, or touch the episode toast. The hook parses what
 * the observer reads and only starts matching when the media changed. Drives
 * the hook with a fake observer and controllable title, match, fetch, mount
 * and unmount calls, and asserts the toast, popup and controller stores and the
 * player commands sent.
 */

vi.unmock('@/common/localization/i18n')

const page = vi.hoisted(() => ({
  config: { mode: 'xpath' } as { mode: string },
}))

const rpc = vi.hoisted(() => ({
  episodeMatch: vi.fn(),
  episodeFetch: vi.fn(),
  extractTitle: vi.fn(),
  titleMappingCommit: vi.fn(),
  mount: vi.fn(),
  unmount: vi.fn(),
}))

vi.mock('@/common/rpcClient/background/client', () => ({
  chromeRpcClient: {
    episodeMatch: rpc.episodeMatch,
    episodeFetch: rpc.episodeFetch,
    extractTitle: rpc.extractTitle,
    titleMappingCommit: rpc.titleMappingCommit,
    providerGetCapabilities: () =>
      Promise.resolve({
        data: {
          status: 'available',
          capabilities: capabilitiesFromManifest({
            search: {},
            episodes: {},
            danmaku: {},
          }),
        },
      }),
    remoteLog: () => Promise.resolve(),
  },
  playerRpcClient: {
    player: {
      'relay:command:apply': (input: {
        data: { content: { kind: string } }
      }) => {
        if (input.data.content.kind === 'mount') {
          return rpc.mount(input)
        }
        if (input.data.content.kind === 'unmount') {
          return rpc.unmount(input)
        }
        return Promise.resolve({ data: undefined })
      },
    },
  },
}))

vi.mock('@/common/telemetry/getTrackingService', () => ({
  getTrackingService: () => ({ track: vi.fn() }),
}))

vi.mock('@/common/options/mountConfig/isPermissive', () => ({
  isConfigPermissive: () => false,
}))

vi.mock('@/content/controller/common/context/useActiveConfig', () => ({
  useActiveConfig: () => page.config,
}))

vi.mock('@/content/controller/common/context/useActiveIntegration', () => ({
  useActiveIntegration: () => null,
}))

vi.mock('./useSyncIntegrationManualMode', () => ({
  useSyncIntegrationManualMode: () => false,
}))

vi.mock('./useWarnIncompleteConfig', () => ({
  useWarnIncompleteConfig: () => false,
}))

vi.mock('@/common/options/providerConfig/useProviderConfig', () => ({
  useProviderConfig: () => ({ configs: [] }),
}))

vi.mock('@/content/controller/common/sourceConfigs', () => ({
  sourceConfigs: () => Promise.resolve([]),
}))

class FakeObserver extends MediaObserver {
  constructor() {
    super()
  }

  setup = vi.fn()

  run = vi.fn()

  reset = vi.fn()
}

interface Deferred<T> {
  promise: Promise<T>
  resolve: (value: T) => void
  reject: (error: unknown) => void
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void
  let reject!: (error: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function localEpisode(title: string) {
  return { id: 1, title, comments: [], commentCount: 3 }
}

function sourceEpisode(title: string) {
  return {
    id: 2,
    seasonId: 7,
    title: 'Episode 1',
    comments: [],
    commentCount: 5,
    season: {
      id: 7,
      title,
      providerConfigId: 'dandanplay',
      manifestId: 'dandanplay',
    },
  }
}

function fetched(title: string, keptStored?: object) {
  return { data: { episode: sourceEpisode(title), keptStored } }
}

function matched(episode: object) {
  return { data: { status: 'success', data: episode, metadata: {} } }
}

function ambiguous(...titles: string[]) {
  return {
    data: {
      status: 'disambiguation',
      data: titles.map((title, index) => ({ id: 9 + index, title })),
      metadata: {},
    },
  }
}

const POLICY: IntegrationPolicy = {
  version: 3,
  options: {},
  title: { regex: [], selector: [] },
  season: { regex: [], selector: [] },
  episode: { regex: [], selector: [] },
  episodeTitle: { regex: [], selector: [] },
}

function aiShow(title: string) {
  return { data: { isShow: true, title, episode: 1 } }
}

function openToasts() {
  return useToast
    .getState()
    .notifications.filter((n) => n.open)
    .map((n) => ({ severity: n.severity, message: n.message }))
}

function progressFor(title: string) {
  return {
    severity: 'info',
    message: `Finding danmaku for ${title} Episode 1…`,
  }
}

function mountedState() {
  const { danmaku } = useStore.getState()
  return {
    isMounted: danmaku.isMounted,
    titles: danmaku.episodes?.map((e) => e.title),
    frameMounted: danmaku.mountedFrameId === 0,
  }
}

const NOTHING_MOUNTED = {
  isMounted: false,
  titles: undefined,
  frameMounted: false,
}

function setVideo(hasVideo: boolean, videoChangeCount: number) {
  act(() => {
    useStore.getState().frame.updateFrame(0, { hasVideo, videoChangeCount })
  })
}

async function settle() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
    await new Promise((resolve) => setImmediate(resolve))
  })
}

async function waitForProgressDelay() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1500)
  })
}

const user: {
  mountChosen?: (episodes: GenericEpisode[]) => Promise<ChosenMountResult>
  refresh?: () => Promise<void>
  unmount?: () => Promise<boolean>
} = {}

function Integration() {
  useIntegrationPolicy()
  const loader = useLoadDanmaku()
  user.mountChosen = loader.mountChosen
  user.refresh = () => loader.refreshComments()
  user.unmount = useUnmountDanmaku().mutateAsync
  return null
}

const initialStore = useStore.getState()
const initialPopup = usePopup.getState()

let root: Root | undefined
let queryClient: QueryClient
let observers: FakeObserver[]
let strict = false

function render() {
  const tree = (
    <QueryClientProvider client={queryClient}>
      <Integration />
    </QueryClientProvider>
  )
  act(() => {
    root?.render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  })
}

function start({ mode = 'xpath', strictMode = false } = {}) {
  page.config = { mode }
  strict = strictMode
  root = createRoot(document.createElement('div'))
  render()
}

function replaceObserver() {
  page.config = { ...page.config }
  render()
}

function currentObserver() {
  return observers[observers.length - 1]
}

async function report(raw: RawMedia) {
  await act(async () => {
    currentObserver().emit('rawMediaChange', raw)
    await Promise.resolve()
  })
}

async function showEpisode(title: string, episode = 1) {
  await report({
    kind: 'fields',
    title,
    episode: String(episode),
    policy: POLICY,
  })
}

async function readPage() {
  await report({ kind: 'pageMeta', html: '<title>page</title>' })
}

function clearMedia() {
  act(() => {
    currentObserver().emit('mediaCleared')
  })
}

function reportError(message: string) {
  act(() => {
    currentObserver().emit('error', new Error(message))
  })
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  useStore.setState(initialStore, true)
  usePopup.setState(initialPopup, true)
  useMatchingTrace.getState().reset()
  useToast.setState({ notifications: [] })
  sharedQueryClient.clear()
  useStore.getState().frame.addFrame({ frameId: 0, url: 'https://a.test/' })
  useStore.getState().frame.setActiveFrame(0)
  useStore.getState().frame.updateFrame(0, {
    started: true,
    hasVideo: true,
    videoChangeCount: 1,
  })

  rpc.episodeMatch.mockReset()
  rpc.episodeFetch.mockReset()
  rpc.extractTitle.mockReset()
  rpc.titleMappingCommit
    .mockReset()
    .mockResolvedValue({ data: { status: 'sightingRecorded' } })
  rpc.mount.mockReset().mockResolvedValue({ data: true })
  rpc.unmount.mockReset().mockResolvedValue({ data: true })

  observers = []
  vi.spyOn(ObserverFactory, 'create').mockImplementation(() => {
    const observer = new FakeObserver()
    observers.push(observer)
    return observer
  })

  queryClient = new QueryClient()
})

afterEach(() => {
  act(() => {
    root?.unmount()
  })
  root = undefined
  vi.useRealTimers()
})

describe('useIntegrationPolicy', () => {
  it('puts a new show in the search box, but not another episode of it', async () => {
    start()
    rpc.episodeMatch.mockResolvedValue(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    expect(usePopup.getState().searchTitle).toBe('Show A')

    act(() => {
      usePopup.getState().setSearchTitle('my own search')
    })
    await showEpisode('Show A', 2)
    await settle()
    expect(usePopup.getState().searchTitle).toBe('my own search')

    await showEpisode('Show B')
    await settle()
    expect(usePopup.getState().searchTitle).toBe('Show B')
  })

  it('mounts the matched episode and reports it', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(matched(sourceEpisode('Show A')))
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))

    await showEpisode('Show A')
    await settle()

    expect(mountedState()).toEqual({
      isMounted: true,
      titles: ['Episode 1'],
      frameMounted: true,
    })
    expect(openToasts()).toEqual([
      {
        severity: 'success',
        message: 'Mounted Show A - Episode 1: 5 comments',
      },
    ])
  })

  it('does not match a title made only of separators', async () => {
    start()

    await showEpisode('...')
    await settle()

    expect(rpc.episodeMatch).not.toHaveBeenCalled()
    expect(useStore.getState().integration.mediaInfo).toBeUndefined()
  })

  it('takes back a local mount that finishes after the observer is replaced', async () => {
    start()
    const mountA = deferred<{ data: boolean }>()
    rpc.mount.mockReturnValueOnce(mountA.promise)
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    expect(rpc.mount).toHaveBeenCalledTimes(1)

    replaceObserver()
    const matchB = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchB.promise)
    await showEpisode('Show B')
    await waitForProgressDelay()

    mountA.resolve({ data: true })
    await settle()
    expect(rpc.unmount).toHaveBeenCalledTimes(1)
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
    expect(openToasts()).toEqual([progressFor('Show B')])

    matchB.resolve(matched(localEpisode('Show B')))
    await settle()
    expect(mountedState()).toEqual({
      isMounted: true,
      titles: ['Show B'],
      frameMounted: true,
    })
    expect(openToasts()).toEqual([
      { severity: 'success', message: 'Mounted Show B Episode 1: 3 comments' },
    ])
  })

  it('takes back a mount that finishes after the integration unmounts', async () => {
    start()
    const mountA = deferred<{ data: boolean }>()
    rpc.mount.mockReturnValueOnce(mountA.promise)
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()

    act(() => {
      root?.unmount()
    })
    root = undefined
    mountA.resolve({ data: true })
    await settle()
    await waitForProgressDelay()

    expect(rpc.unmount).toHaveBeenCalledTimes(1)
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
    expect(openToasts()).toEqual([])
  })

  it('drops a match that finishes after the video is replaced', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')

    setVideo(true, 2)
    matchA.resolve(matched(localEpisode('Show A')))
    await settle()

    expect(rpc.mount).not.toHaveBeenCalled()
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
    await waitForProgressDelay()
    expect(openToasts()).toEqual([])
  })

  it('drops late work the same way under StrictMode', async () => {
    start({ strictMode: true })
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')

    setVideo(true, 2)
    matchA.resolve(matched(localEpisode('Show A')))
    await settle()
    expect(rpc.mount).not.toHaveBeenCalled()

    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show B')))
    await showEpisode('Show B')
    await settle()

    expect(rpc.mount).toHaveBeenCalledTimes(1)
    expect(mountedState().titles).toEqual(['Show B'])
    expect(openToasts()).toEqual([
      { severity: 'success', message: 'Mounted Show B Episode 1: 3 comments' },
    ])
  })

  it.each([
    [
      'resolves',
      (fetch: Deferred<unknown>) => fetch.resolve(fetched('Show A')),
    ],
    [
      'resolves with fewer comments than stored',
      (fetch: Deferred<unknown>) =>
        fetch.resolve(fetched('Show A', { fetchedCount: 1, storedCount: 5 })),
    ],
    ['fails', (fetch: Deferred<unknown>) => fetch.reject(new Error('timeout'))],
  ])('ignores a fetch that %s after the video went away', async (_, finish) => {
    start()
    const fetchA = deferred<unknown>()
    rpc.episodeFetch.mockReturnValueOnce(fetchA.promise)
    rpc.episodeMatch.mockResolvedValueOnce(matched(sourceEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    expect(rpc.episodeFetch).toHaveBeenCalledTimes(1)

    setVideo(false, 1)
    setVideo(true, 2)
    const matchB = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchB.promise)
    await showEpisode('Show B')
    await waitForProgressDelay()

    finish(fetchA)
    await settle()
    expect(rpc.mount).not.toHaveBeenCalled()
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
    expect(openToasts()).toEqual([progressFor('Show B')])
  })

  it('keeps the newer mount when the unmount before it finishes late', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    expect(mountedState().titles).toEqual(['Show A'])

    const unmountA = deferred<{ data: boolean }>()
    rpc.unmount.mockReturnValueOnce(unmountA.promise)
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show B')))
    await showEpisode('Show B')
    await settle()
    unmountA.resolve({ data: true })
    await settle()

    expect(mountedState()).toEqual({
      isMounted: true,
      titles: ['Show B'],
      frameMounted: true,
    })
  })

  describe('season selection', () => {
    it('applies a season picked for the current episode and closes itself', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()

      const { selection, isOpen, tab } = usePopup.getState()
      expect({ isOpen, tab, label: selection?.label }).toEqual({
        isOpen: true,
        tab: PopupTab.Selector,
        label: 'Show A Episode 1',
      })

      rpc.episodeMatch.mockResolvedValueOnce(matched(sourceEpisode('Show A')))
      rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
      await act(async () => {
        await selection?.apply(selection.seasons[0])
      })

      expect(rpc.episodeMatch).toHaveBeenLastCalledWith(
        expect.objectContaining({ title: 'Show A', seasonId: 9 }),
        { silent: true }
      )
      expect(mountedState().titles).toEqual(['Episode 1'])
      expect(usePopup.getState()).toMatchObject({
        isOpen: false,
        selection: undefined,
      })
    })

    it('withdraws the offer and ignores its apply once the page moves on', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()
      const offered = usePopup.getState().selection
      expect(offered).toBeDefined()

      const matchB = deferred<unknown>()
      rpc.episodeMatch.mockReturnValueOnce(matchB.promise)
      await showEpisode('Show B')
      await waitForProgressDelay()
      expect(usePopup.getState().selection).toBeUndefined()

      await act(async () => {
        await offered?.apply(offered.seasons[0] as Season)
      })
      expect(rpc.episodeMatch).toHaveBeenCalledTimes(2)
      expect(rpc.episodeFetch).not.toHaveBeenCalled()
      expect(openToasts()).toEqual([progressFor('Show B')])
    })

    it('drops an apply whose match finishes after the page moved on', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()
      const offered = usePopup.getState().selection
      expect(offered).toBeDefined()
      act(() => {
        usePopup.getState().setTab(PopupTab.Search)
      })

      const matchApplied = deferred<unknown>()
      rpc.episodeMatch.mockReturnValueOnce(matchApplied.promise)
      let applying: Promise<void> | undefined
      act(() => {
        applying = offered?.apply(offered.seasons[0] as Season)
      })
      setVideo(true, 2)
      matchApplied.resolve(matched(sourceEpisode('Show A')))
      await act(async () => {
        await applying
      })

      expect(rpc.episodeFetch).not.toHaveBeenCalled()
      expect(usePopup.getState()).toMatchObject({
        isOpen: true,
        tab: PopupTab.Search,
      })
    })

    it('stays available after the popup is closed and applies once at a time', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()
      const offered = usePopup.getState().selection
      act(() => {
        usePopup.getState().toggleOpen(false)
        usePopup.getState().toggleOpen(true)
      })
      expect(usePopup.getState().selection).toBe(offered)

      const matchApplied = deferred<unknown>()
      rpc.episodeMatch.mockReturnValueOnce(matchApplied.promise)
      let first: Promise<void> | undefined
      let second: Promise<void> | undefined
      act(() => {
        first = offered?.apply(offered.seasons[0] as Season)
        second = offered?.apply(offered.seasons[1] as Season)
      })
      matchApplied.resolve(matched(localEpisode('Show A')))
      rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
      await act(async () => {
        await Promise.all([first, second])
      })

      expect(rpc.episodeMatch).toHaveBeenCalledTimes(2)
      expect(mountedState().titles).toEqual(['Show A'])
    })

    it('stays up when the picked season has no such episode', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()
      const offered = usePopup.getState().selection

      rpc.episodeMatch.mockResolvedValueOnce({
        data: { status: 'notFound', data: null, cause: 'none' },
      })
      await act(async () => {
        await offered?.apply(offered.seasons[1] as Season)
      })

      expect(usePopup.getState()).toMatchObject({
        selection: offered,
        isOpen: true,
        tab: PopupTab.Selector,
      })
      expect(openToasts()).toEqual([
        { severity: 'error', message: 'No episode found for Show A Movie' },
      ])
    })

    it('gives each offer its own id', async () => {
      start()
      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show A', 'Show A Movie')
      )
      await showEpisode('Show A')
      await settle()
      const first = usePopup.getState().selection

      rpc.episodeMatch.mockResolvedValueOnce(
        ambiguous('Show B', 'Show B Movie')
      )
      await showEpisode('Show B')
      await settle()
      const second = usePopup.getState().selection

      expect(second?.id).toBeDefined()
      expect(second?.id).not.toBe(first?.id)
    })

    it('does not open the selector for an episode the page moved on from', async () => {
      start()
      const matchA = deferred<unknown>()
      rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
      await showEpisode('Show A')
      rpc.episodeMatch.mockReturnValueOnce(deferred<unknown>().promise)
      await showEpisode('Show B')
      await waitForProgressDelay()

      matchA.resolve(ambiguous('Show A Movie'))
      await settle()
      expect(usePopup.getState()).toMatchObject({
        isOpen: false,
        selection: undefined,
      })
      expect(openToasts()).toEqual([progressFor('Show B')])
    })
  })

  it('lets an episode in flight finish after a passing observer error', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')
    await waitForProgressDelay()

    reportError('No title')
    expect(openToasts()).toEqual([{ severity: 'error', message: 'No title' }])

    matchA.resolve(matched(localEpisode('Show A')))
    await settle()
    expect(mountedState().titles).toEqual(['Show A'])
    expect(openToasts()).toEqual([
      { severity: 'success', message: 'Mounted Show A Episode 1: 3 comments' },
    ])
  })

  it('shows an observer error when nothing is in flight', () => {
    start()
    reportError('Policy not found')

    expect(openToasts()).toEqual([
      { severity: 'error', message: 'Policy not found' },
    ])
  })

  it('drops a match in flight when the observer clears its media', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')

    clearMedia()
    matchA.resolve(matched(localEpisode('Show A')))
    await settle()

    expect(rpc.episodeMatch).toHaveBeenCalledTimes(1)
    expect(rpc.mount).not.toHaveBeenCalled()
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
  })

  it('stops matching in flight when the user unmounts', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    const matchB = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchB.promise)
    await showEpisode('Show B')
    await waitForProgressDelay()

    await act(async () => {
      await user.unmount?.()
    })
    matchB.resolve(matched(localEpisode('Show B')))
    await settle()

    expect(rpc.mount).toHaveBeenCalledTimes(1)
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
    expect(openToasts()).toEqual([
      { severity: 'info', message: 'Danmaku Unmounted' },
    ])
  })

  it('unmounts the frame showing the danmaku when the next episode arrives in another frame', async () => {
    start()
    act(() => {
      useStore.getState().frame.addFrame({ frameId: 1, url: 'https://b.test/' })
      useStore.getState().frame.updateFrame(1, {
        started: true,
        hasVideo: true,
        videoChangeCount: 1,
      })
    })
    const mountPicked = deferred<{ data: boolean }>()
    rpc.mount.mockReturnValueOnce(mountPicked.promise)
    let picking: Promise<ChosenMountResult> | undefined
    act(() => {
      picking = user.mountChosen?.([localEpisode('Picked') as never])
    })
    await settle()
    expect(rpc.mount).toHaveBeenCalledWith(
      expect.objectContaining({ frameId: 0 })
    )
    act(() => {
      useStore.getState().frame.setActiveFrame(1)
    })
    mountPicked.resolve({ data: true })
    await act(async () => {
      await picking
    })
    expect(useStore.getState().danmaku.mountedFrameId).toBe(0)

    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show B')))
    await showEpisode('Show B')
    await settle()

    expect(rpc.unmount).toHaveBeenCalledWith(
      expect.objectContaining({ frameId: 0 })
    )
    expect(useStore.getState().danmaku.mountedFrameId).toBe(1)
  })

  it('does not report a picked mount whose frame went away before it replied', async () => {
    start()
    const mountPicked = deferred<{ data: boolean }>()
    rpc.mount.mockReturnValueOnce(mountPicked.promise)
    let picking: Promise<ChosenMountResult> | undefined
    act(() => {
      picking = user.mountChosen?.([localEpisode('Picked') as never])
    })
    await settle()

    act(() => {
      useStore.getState().frame.removeFrame(0)
    })
    mountPicked.resolve({ data: true })
    await act(async () => {
      await picking
    })

    expect(mountedState().isMounted).toBe(false)
    expect(openToasts()).toEqual([])
  })

  it('gives way to danmaku the user picks while matching is in flight', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')
    await waitForProgressDelay()

    await act(async () => {
      await user.mountChosen?.([localEpisode('Picked') as never])
    })
    matchA.resolve(matched(localEpisode('Show A')))
    await settle()

    expect(rpc.mount).toHaveBeenCalledTimes(1)
    expect(mountedState().titles).toEqual(['Picked'])
    expect(openToasts()).toEqual([
      { severity: 'success', message: 'Mounted Picked: 3 comments' },
    ])
  })

  it('reports a pick that fails to mount once, without rejecting', async () => {
    start()
    rpc.mount.mockRejectedValueOnce(new Error('The player went away'))

    await act(async () => {
      await expect(
        user.mountChosen?.([localEpisode('Picked') as never])
      ).resolves.toEqual({
        status: 'failed',
        error: expect.objectContaining({ message: 'The player went away' }),
      })
    })

    expect(mountedState().isMounted).toBe(false)
    expect(openToasts()).toEqual([
      { severity: 'error', message: expect.any(String) },
    ])
  })

  it('drops an AI result that arrives after the user picked danmaku', async () => {
    const parse = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parse.promise)
    start({ mode: 'ai' })
    await readPage()

    await act(async () => {
      await user.mountChosen?.([localEpisode('Picked') as never])
    })
    parse.resolve(aiShow('Show A'))
    await settle()

    expect(rpc.episodeMatch).not.toHaveBeenCalled()
    expect(rpc.unmount).not.toHaveBeenCalled()
    expect(mountedState().titles).toEqual(['Picked'])
    const stages = useMatchingTrace.getState().observation?.stages ?? []
    const parseRow = stages.find((record) => record.stage === 'parse')
    expect(parseRow).toMatchObject({ status: 'cancelled' })
  })

  it('drops an AI parse error that arrives after the user picked danmaku', async () => {
    const parse = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parse.promise)
    start({ mode: 'ai' })
    await readPage()

    await act(async () => {
      await user.mountChosen?.([localEpisode('Picked') as never])
    })
    parse.reject(new Error('quota exceeded'))
    await settle()

    expect(openToasts().map((toast) => toast.severity)).not.toContain('error')
    expect(useStore.getState().integration.errorMessage).toBeUndefined()
    expect(mountedState().titles).toEqual(['Picked'])
  })

  it('keeps a newer refresh toast when an older refresh finishes late', async () => {
    start()
    await act(async () => {
      await user.mountChosen?.([sourceEpisode('Show A') as never])
    })
    const fetchA = deferred<unknown>()
    rpc.episodeFetch.mockReturnValueOnce(fetchA.promise)
    let refreshingA: Promise<void> | undefined
    act(() => {
      refreshingA = user.refresh?.()
    })
    await act(async () => {
      await user.mountChosen?.([sourceEpisode('Show B') as never])
    })
    rpc.episodeFetch.mockReturnValueOnce(deferred<unknown>().promise)
    act(() => {
      void user.refresh?.()
    })

    fetchA.resolve(fetched('Show A'))
    await act(async () => {
      await refreshingA
    })

    expect(openToasts()).toContainEqual({
      severity: 'info',
      message: 'Refreshing danmaku',
    })
  })

  it('clears the refresh toast when the refresh is cut short by a new mount', async () => {
    start()
    await act(async () => {
      await user.mountChosen?.([sourceEpisode('Show A') as never])
    })
    const fetchA = deferred<unknown>()
    rpc.episodeFetch.mockReturnValueOnce(fetchA.promise)
    let refreshingA: Promise<void> | undefined
    act(() => {
      refreshingA = user.refresh?.()
    })
    await act(async () => {
      await user.mountChosen?.([sourceEpisode('Show B') as never])
    })

    fetchA.resolve(fetched('Show A'))
    await act(async () => {
      await refreshingA
    })

    expect(openToasts()).not.toContainEqual({
      severity: 'info',
      message: 'Refreshing danmaku',
    })
  })

  it('shows no error for a refresh that fails after it was cut short', async () => {
    start()
    await act(async () => {
      await user.mountChosen?.([sourceEpisode('Show A') as never])
    })
    const fetchA = deferred<unknown>()
    rpc.episodeFetch.mockReturnValueOnce(fetchA.promise)
    let refreshingA: Promise<void> | undefined
    act(() => {
      refreshingA = user.refresh?.()
    })
    await act(async () => {
      await user.mountChosen?.([localEpisode('Show B') as never])
    })

    fetchA.reject(new Error('HTTP 500'))
    await act(async () => {
      await refreshingA
    })

    expect(openToasts().map((toast) => toast.severity)).not.toContain('error')
  })

  it('clears AI parsing progress when parsing ends without a show', async () => {
    const parse = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parse.promise)
    start({ mode: 'ai' })
    await readPage()
    await waitForProgressDelay()
    expect(openToasts()).toEqual([
      { severity: 'info', message: 'Using AI to parse show information' },
    ])

    parse.resolve({ data: { isShow: false } })
    await settle()
    expect(openToasts()).toEqual([])
  })

  it('shows nothing for an AI parse that fails after the video is replaced', async () => {
    const parseA = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parseA.promise)
    start({ mode: 'ai' })
    await readPage()
    expect(rpc.extractTitle).toHaveBeenCalledTimes(1)

    setVideo(true, 2)
    parseA.reject(new Error('quota exceeded'))
    await settle()

    expect(openToasts()).toEqual([])
    expect(useStore.getState().integration.errorMessage).toBeUndefined()

    rpc.extractTitle.mockResolvedValueOnce(aiShow('Show B'))
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show B')))
    await readPage()
    await settle()
    expect(mountedState().titles).toEqual(['Show B'])
    expect(openToasts()).toEqual([
      { severity: 'success', message: 'Mounted Show B Episode 1: 3 comments' },
    ])
  })
})

describe('parsing what the observer reads', () => {
  it('does not match again when the page reports the same episode', async () => {
    start()
    rpc.episodeMatch.mockResolvedValue(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()
    await showEpisode('Show A')
    await settle()

    expect(rpc.episodeMatch).toHaveBeenCalledTimes(1)
    expect(mountedState().titles).toEqual(['Show A'])
  })

  it('matches the same episode again once a failed parse recovers', async () => {
    start()
    rpc.episodeMatch.mockResolvedValue(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()

    await readPage()
    await settle()
    expect(useStore.getState().integration.errorMessage).toBe(
      'Rules cannot read page HTML'
    )

    await showEpisode('Show A')
    await settle()
    expect(rpc.episodeMatch).toHaveBeenCalledTimes(2)
    expect(useStore.getState().integration.errorMessage).toBeUndefined()
  })

  it('drops a parse that a newer reading of the page replaced', async () => {
    const parseA = deferred<unknown>()
    const parseB = deferred<unknown>()
    rpc.extractTitle
      .mockReturnValueOnce(parseA.promise)
      .mockReturnValueOnce(parseB.promise)
    rpc.episodeMatch.mockResolvedValue(matched(localEpisode('Show B')))
    start({ mode: 'ai' })
    await readPage()
    await act(async () => {
      currentObserver().emit('rawMediaChange', {
        kind: 'pageMeta',
        html: '<title>page B</title>',
      })
      await Promise.resolve()
    })

    parseB.resolve(aiShow('Show B'))
    await settle()
    parseA.resolve(aiShow('Show A'))
    await settle()

    expect(rpc.episodeMatch).toHaveBeenCalledTimes(1)
    expect(useStore.getState().integration.mediaInfo?.title).toBe('Show B')
  })

  it('drops a parse that finishes after the observer cleared its media', async () => {
    const parse = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parse.promise)
    start({ mode: 'ai' })
    await readPage()

    clearMedia()
    parse.resolve(aiShow('Show A'))
    await settle()

    expect(rpc.episodeMatch).not.toHaveBeenCalled()
    expect(openToasts()).toEqual([])
  })
})

describe('saving the mapping after a mount', () => {
  const proposal = { providerConfigId: 'p1', seasonId: 7, via: 'auto-search' }

  function proposed(episode: object, expectedVersion: number | null = null) {
    return {
      data: {
        status: 'success',
        data: episode,
        metadata: {
          strategy: 'search',
          save: { kind: 'link', link: proposal, expectedVersion },
        },
      },
    }
  }

  function commitStage() {
    const stages = useMatchingTrace
      .getState()
      .runs.at(-1)
      ?.attempts.at(-1)?.stages
    const commit = stages?.find((stage) => stage.stage === 'commit')
    return commit && { status: commit.status, reason: commit.reason }
  }

  it('commits the link the match asked for against the version it matched with', async () => {
    start()
    rpc.titleMappingCommit.mockResolvedValueOnce({
      data: { status: 'committed' },
    })
    rpc.episodeMatch.mockResolvedValueOnce(
      proposed(sourceEpisode('Show A'), 42)
    )
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await showEpisode('Show A')
    await settle()

    expect(rpc.titleMappingCommit).toHaveBeenCalledWith(
      expect.objectContaining({
        identity: expect.objectContaining({ title: 'show a' }),
        displayTitle: 'Show A',
        link: proposal,
        expectedVersion: 42,
        sighting: expect.objectContaining({ parsedBy: 'rules' }),
      }),
      { silent: true }
    )
    expect(commitStage()).toEqual({ status: 'ok', reason: 'committed' })
  })

  it('saves nothing for a mount that finishes after the video is replaced', async () => {
    start()
    const mount = deferred<unknown>()
    rpc.mount.mockReturnValueOnce(mount.promise)
    rpc.episodeMatch.mockResolvedValueOnce(
      proposed(sourceEpisode('Show A'), 42)
    )
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await showEpisode('Show A')
    await settle()

    setVideo(true, 2)
    mount.resolve({ data: true })
    await settle()

    expect(rpc.titleMappingCommit).not.toHaveBeenCalled()
    expect(mountedState()).toEqual(NOTHING_MOUNTED)
  })

  it('records a kept manual mapping as skipped', async () => {
    start()
    rpc.titleMappingCommit.mockResolvedValueOnce({
      data: { status: 'kept', reason: 'manual' },
    })
    rpc.episodeMatch.mockResolvedValueOnce(proposed(sourceEpisode('Show A')))
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await showEpisode('Show A')
    await settle()

    expect(commitStage()).toEqual({
      status: 'skipped',
      reason: 'mappingKeptManual',
    })
  })

  it('keeps the comments up when the commit fails', async () => {
    start()
    rpc.titleMappingCommit.mockRejectedValueOnce(new Error('db closed'))
    rpc.episodeMatch.mockResolvedValueOnce(proposed(sourceEpisode('Show A')))
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await showEpisode('Show A')
    await settle()

    expect(mountedState().titles).toEqual(['Episode 1'])
    expect(commitStage()).toEqual({ status: 'failed', reason: 'commitFailed' })
  })

  it('saves nothing for a local episode matched by title', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show A')))
    await showEpisode('Show A')
    await settle()

    expect(mountedState().titles).toEqual(['Show A'])
    expect(commitStage()).toBeUndefined()
  })
})

describe('matching trace', () => {
  function rows(stages: StageRecord[]) {
    return stages.map(({ stage, status, reason }) => ({
      stage,
      status,
      reason,
    }))
  }

  function latestRun() {
    return useMatchingTrace.getState().runs.at(-1)
  }

  function matchedBy(strategy: string, episode: object, save?: object) {
    return {
      data: { status: 'success', data: episode, metadata: { strategy, save } },
    }
  }

  it('records every stage of a matched episode through mount', async () => {
    start()
    expect(rows(useMatchingTrace.getState().observation?.stages ?? [])).toEqual(
      [{ stage: 'capture', status: 'waiting', reason: 'waitingForNodes' }]
    )

    rpc.episodeMatch.mockResolvedValueOnce(
      matchedBy('mapping', sourceEpisode('Show A'), {
        kind: 'sighting',
        expectedVersion: 1,
      })
    )
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await showEpisode('Show A')
    await settle()

    const run = latestRun()
    expect(rows(run?.observation ?? [])).toEqual([
      { stage: 'capture', status: 'ok', reason: 'nodesFound' },
      { stage: 'parse', status: 'ok', reason: 'parsed' },
    ])
    expect(run?.observation[1].detail.parser).toBe('rules')
    expect(rows(run?.attempts[0].stages ?? [])).toEqual([
      { stage: 'match', status: 'ok', reason: 'resolved' },
      { stage: 'fetch', status: 'ok', reason: 'fetched' },
      { stage: 'mount', status: 'ok', reason: 'mounted' },
      { stage: 'commit', status: 'ok', reason: 'sightingRecorded' },
    ])
    expect(run?.attempts[0].stages.map((s) => s.detail)).toEqual([
      { strategy: 'mapping', season: 'Show A', episode: 'Episode 1' },
      { commentCount: 5 },
      {},
      {},
    ])
  })

  it('skips fetching for a local episode', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(
      matchedBy('local', localEpisode('Show A'))
    )
    await showEpisode('Show A')
    await settle()

    expect(rows(latestRun()?.attempts[0].stages ?? [])).toEqual([
      { stage: 'match', status: 'ok', reason: 'resolved' },
      { stage: 'fetch', status: 'skipped', reason: 'localEpisode' },
      { stage: 'mount', status: 'ok', reason: 'mounted' },
    ])
  })

  it('records a picked season as the next attempt of the same run', async () => {
    start()
    rpc.episodeMatch.mockResolvedValueOnce(ambiguous('Show A', 'Show A Movie'))
    await showEpisode('Show A')
    await settle()

    expect(rows(latestRun()?.attempts[0].stages ?? [])).toEqual([
      { stage: 'match', status: 'waiting', reason: 'needsSelection' },
    ])

    const { selection } = usePopup.getState()
    rpc.episodeMatch.mockResolvedValueOnce({
      data: { status: 'notFound', data: null, cause: 'none' },
    })
    await act(async () => {
      await selection?.apply(selection.seasons[1])
    })
    rpc.episodeMatch.mockResolvedValueOnce(matched(sourceEpisode('Show A')))
    rpc.episodeFetch.mockResolvedValueOnce(fetched('Show A'))
    await act(async () => {
      await selection?.apply(selection.seasons[0])
    })

    const run = latestRun()
    expect(useMatchingTrace.getState().runs).toHaveLength(1)
    expect(
      run?.attempts.map((attempt) => ({
        n: attempt.n,
        trigger: attempt.trigger,
        stages: rows(attempt.stages),
      }))
    ).toEqual([
      {
        n: 1,
        trigger: 'initial',
        stages: [{ stage: 'match', status: 'ok', reason: 'seasonsOffered' }],
      },
      {
        n: 2,
        trigger: 'picked',
        stages: [
          { stage: 'selection', status: 'ok', reason: 'seasonPicked' },
          { stage: 'match', status: 'failed', reason: 'notFound' },
        ],
      },
      {
        n: 3,
        trigger: 'picked',
        stages: [
          { stage: 'selection', status: 'ok', reason: 'seasonPicked' },
          { stage: 'match', status: 'ok', reason: 'resolved' },
          { stage: 'fetch', status: 'ok', reason: 'fetched' },
          { stage: 'mount', status: 'ok', reason: 'mounted' },
        ],
      },
    ])
    expect(run?.attempts[2].stages[0].detail.season).toBe('Show A')
  })

  it('keeps a match in flight running after a passing observer error', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')
    await settle()

    reportError('No title')
    expect(rows(useMatchingTrace.getState().observation?.stages ?? [])).toEqual(
      [
        { stage: 'capture', status: 'ok', reason: 'nodesFound' },
        { stage: 'parse', status: 'failed', reason: 'parseFailed' },
      ]
    )
    expect(rows(latestRun()?.attempts[0].stages ?? [])).toEqual([
      { stage: 'match', status: 'running', reason: 'matching' },
    ])

    matchA.resolve(matched(localEpisode('Show A')))
    await settle()
    expect(latestRun()?.attempts[0].stages.at(-1)).toMatchObject({
      stage: 'mount',
      status: 'ok',
    })
  })

  it('cancels only the unfinished stages of a run the page moved on from', async () => {
    start()
    const matchA = deferred<unknown>()
    rpc.episodeMatch.mockReturnValueOnce(matchA.promise)
    await showEpisode('Show A')
    await settle()

    rpc.episodeMatch.mockResolvedValueOnce(matched(localEpisode('Show B')))
    await showEpisode('Show B')
    await settle()
    matchA.resolve(matched(localEpisode('Show A')))
    await settle()

    const [first, second] = useMatchingTrace.getState().runs
    expect(rows(first.attempts[0].stages)).toEqual([
      { stage: 'match', status: 'cancelled', reason: 'matching' },
    ])
    expect(second.attempts[0].stages.at(-1)).toMatchObject({
      stage: 'mount',
      status: 'ok',
    })

    setVideo(false, 1)
    expect(latestRun()?.attempts[0].stages.at(-1)).toMatchObject({
      stage: 'mount',
      status: 'ok',
    })
  })

  it('keeps the error of an AI parse that failed', async () => {
    rpc.extractTitle.mockRejectedValueOnce(new Error('quota exceeded'))
    start({ mode: 'ai' })
    await readPage()
    await settle()

    const parse = useMatchingTrace.getState().observation?.stages.at(-1)
    expect(parse).toMatchObject({
      stage: 'parse',
      status: 'failed',
      reason: 'parseFailed',
      detail: { error: 'quota exceeded' },
    })
  })

  it('records an AI parse that ends without a show', async () => {
    const parse = deferred<unknown>()
    rpc.extractTitle.mockReturnValueOnce(parse.promise)
    start({ mode: 'ai' })
    await readPage()
    expect(rows(useMatchingTrace.getState().observation?.stages ?? [])).toEqual(
      [
        { stage: 'capture', status: 'ok', reason: 'pageRead' },
        { stage: 'parse', status: 'running', reason: 'parsing' },
      ]
    )

    parse.resolve({ data: { isShow: false } })
    await settle()
    expect(
      rows(useMatchingTrace.getState().observation?.stages ?? []).at(-1)
    ).toEqual({ stage: 'parse', status: 'failed', reason: 'noMedia' })
    expect(
      useMatchingTrace.getState().observation?.stages[1].detail.parser
    ).toBe('ai')
  })
})
