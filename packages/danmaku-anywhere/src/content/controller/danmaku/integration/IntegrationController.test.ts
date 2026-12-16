import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from '@/common/components/Toast/toastStore'

import '@/common/localization/i18n'

import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { queryClient } from '@/common/queries/queryClient'
import { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'
import { ObserverFactory } from '@/content/controller/danmaku/integration/observers/ObserverFactory'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { IntegrationController } from './IntegrationController'

/**
 * The controller runs automatic matching without React: it watches the page
 * through an observer, matches and mounts what the page shows, saves what the
 * match asked for, and drops work for a video the page has replaced. Drives
 * it with a fake observer and controllable match, fetch and mount calls, and
 * asserts the controller store, the toasts and the commit sent.
 */

vi.unmock('@/common/localization/i18n')

// lint-specs-allow-unused-mock: the controller reaches the RPC client and the
// source configs through the matcher and the loader, not its own imports.

const rpc = vi.hoisted(() => ({
  episodeMatch: vi.fn(),
  episodeFetch: vi.fn(),
  titleMappingCommit: vi.fn(),
  mount: vi.fn(),
}))

vi.mock('@/common/rpcClient/background/client', () => ({
  chromeRpcClient: {
    episodeMatch: rpc.episodeMatch,
    episodeFetch: rpc.episodeFetch,
    titleMappingCommit: rpc.titleMappingCommit,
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
        return Promise.resolve({ data: true })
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

const POLICY: IntegrationPolicy = {
  version: 3,
  options: {},
  title: { regex: [], selector: [] },
  season: { regex: [], selector: [] },
  episode: { regex: [], selector: [] },
  episodeTitle: { regex: [], selector: [] },
}

const CONFIG = { mode: 'xpath' } as MountConfig

const LINK = { providerConfigId: 'p1', seasonId: 7, via: 'auto-search' }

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

function matchedWithLink(title: string) {
  return {
    data: {
      status: 'success',
      data: sourceEpisode(title),
      metadata: {
        strategy: 'search',
        save: { kind: 'link', link: LINK, expectedVersion: null },
      },
    },
  }
}

const initialStore = useStore.getState()
const initialPopup = usePopup.getState()

let observers: FakeObserver[]
let controller: IntegrationController

function showEpisode(title: string) {
  observers.at(-1)?.emit('rawMediaChange', {
    kind: 'fields',
    title,
    episode: '1',
    policy: POLICY,
  })
}

async function settle() {
  await vi.advanceTimersByTimeAsync(0)
  await new Promise((resolve) => setImmediate(resolve))
}

function openToasts() {
  return useToast
    .getState()
    .notifications.filter((n) => n.open)
    .map((n) => n.message)
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
  useStore.setState(initialStore, true)
  usePopup.setState(initialPopup, true)
  useMatchingTrace.getState().reset()
  useToast.setState({ notifications: [] })
  queryClient.clear()
  useStore.getState().frame.addFrame({ frameId: 0, url: 'https://a.test/' })
  useStore.getState().frame.setActiveFrame(0)
  useStore.getState().frame.updateFrame(0, {
    started: true,
    hasVideo: true,
    videoChangeCount: 1,
  })

  rpc.episodeMatch.mockReset()
  rpc.episodeFetch.mockReset()
  rpc.titleMappingCommit
    .mockReset()
    .mockResolvedValue({ data: { status: 'committed' } })
  rpc.mount.mockReset().mockResolvedValue({ data: true })

  observers = []
  vi.spyOn(ObserverFactory, 'create').mockImplementation(() => {
    const observer = new FakeObserver()
    observers.push(observer)
    return observer
  })

  controller = new IntegrationController(vi.fn())
  controller.setVideo('0:1')
  controller.configure({ config: CONFIG, policy: POLICY })
})

afterEach(() => {
  controller.dispose()
  vi.useRealTimers()
})

describe('IntegrationController', () => {
  it('mounts the matched episode, reports it and saves the link', async () => {
    rpc.episodeMatch.mockResolvedValueOnce(matchedWithLink('Show A'))
    rpc.episodeFetch.mockResolvedValueOnce({
      data: { episode: sourceEpisode('Show A') },
    })

    showEpisode('Show A')
    await settle()

    expect(useStore.getState().danmaku.isMounted).toBe(true)
    expect(openToasts()).toEqual(['Mounted Show A - Episode 1: 5 comments'])
    expect(rpc.titleMappingCommit).toHaveBeenCalledWith(
      expect.objectContaining({ link: LINK, expectedVersion: null }),
      { silent: true }
    )
  })

  it('saves nothing for a match the next video replaced', async () => {
    let finishMatch: (value: unknown) => void = () => {}
    rpc.episodeMatch.mockReturnValueOnce(
      new Promise((resolve) => {
        finishMatch = resolve
      })
    )

    showEpisode('Show A')
    await settle()
    controller.setVideo('0:2')
    finishMatch(matchedWithLink('Show A'))
    await settle()

    expect(rpc.episodeFetch).not.toHaveBeenCalled()
    expect(rpc.titleMappingCommit).not.toHaveBeenCalled()
    expect(useStore.getState().danmaku.isMounted).toBe(false)
  })

  it('stops watching the page and clears the integration when switched off', async () => {
    rpc.episodeMatch.mockResolvedValueOnce(matchedWithLink('Show A'))
    rpc.episodeFetch.mockResolvedValueOnce({
      data: { episode: sourceEpisode('Show A') },
    })
    showEpisode('Show A')
    await settle()

    controller.configure(null)

    expect(useStore.getState().integration.mediaInfo).toBeUndefined()
    expect(useStore.getState().integration.active).toBe(false)
  })
})
