import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useToast } from '@/common/components/Toast/toastStore'

import '@/common/localization/i18n'

import { LoggerSymbol } from '@/common/Logger'
import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'
import { ObserverFactory } from '@/content/controller/danmaku/integration/observers/ObserverFactory'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { createTestContainer } from '@/tests/createTestContainer'
import { makeEpisode, makeSeason } from '@/tests/factories'
import { silentLogger } from '@/tests/silentLogger'
import { EpisodePipeline, type FindOutcome } from './EpisodePipeline'
import { IntegrationController } from './IntegrationController'

/**
 * The controller runs automatic matching without React: it watches the page
 * through an observer, hands each new episode to the pipeline, reports the
 * outcome, offers the seasons of an ambiguous match, and drops work for a
 * video the page has replaced. Builds it from the container with a fake
 * observer and pipeline, and asserts the toasts, the selector and the
 * controller store.
 */

vi.unmock('@/common/localization/i18n')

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

const CONFIG = {
  mode: 'xpath',
  patterns: ['https://example.com/*'],
} as MountConfig

function sourceEpisode(title: string) {
  return {
    ...makeEpisode({ id: 2, seasonId: 7, title: 'Episode 1', commentCount: 5 }),
    season: makeSeason({ id: 7, title }),
  }
}

const SEASONS = [
  makeSeason({ id: 9, title: 'Show A' }),
  makeSeason({ id: 10, title: 'Show A 2' }),
]

const initialStore = useStore.getState()
const initialPopup = usePopup.getState()

let observers: FakeObserver[]
let find: ReturnType<typeof vi.fn<EpisodePipeline['find']>>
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

  observers = []
  vi.spyOn(ObserverFactory, 'create').mockImplementation(() => {
    const observer = new FakeObserver()
    observers.push(observer)
    return observer
  })

  find = vi.fn<EpisodePipeline['find']>()
  controller = createTestContainer(
    [],
    [
      {
        identifier: EpisodePipeline,
        value: { find } satisfies Pick<EpisodePipeline, 'find'>,
      },
      {
        identifier: ProviderConfigService,
        value: { getAll: async () => [] } satisfies Pick<
          ProviderConfigService,
          'getAll'
        >,
      },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(IntegrationController)
  controller.start(vi.fn())
  controller.setVideo('0:1')
  controller.configure({ config: CONFIG, policy: POLICY })
})

afterEach(() => {
  controller.dispose()
  vi.useRealTimers()
})

describe('IntegrationController', () => {
  it('hands a new episode to the pipeline and reports what it mounted', async () => {
    find.mockResolvedValueOnce({
      status: 'mounted',
      episode: sourceEpisode('Show A'),
    })

    showEpisode('Show A')
    await settle()

    expect(useStore.getState().integration.mediaInfo?.title).toBe('Show A')
    expect(openToasts()).toEqual(['Mounted Show A - Episode 1: 5 comments'])
  })

  it('reports nothing for an episode the next video replaced', async () => {
    let finish: (outcome: FindOutcome) => void = () => {}
    find.mockReturnValueOnce(
      new Promise((resolve) => {
        finish = resolve
      })
    )

    showEpisode('Show A')
    await settle()
    controller.setVideo('0:2')
    finish({ status: 'mounted', episode: sourceEpisode('Show A') })
    await settle()

    expect(openToasts()).toEqual([])
  })

  it('offers the seasons of an ambiguous match until switched off', async () => {
    find.mockResolvedValueOnce({ status: 'ambiguous', seasons: SEASONS })

    showEpisode('Show A')
    await settle()
    expect(usePopup.getState().selection?.seasons).toEqual(SEASONS)

    controller.configure(null)

    expect(usePopup.getState().selection).toBeUndefined()
    expect(useStore.getState().integration.active).toBe(false)
    expect(useStore.getState().integration.mediaInfo).toBeUndefined()
  })
})
