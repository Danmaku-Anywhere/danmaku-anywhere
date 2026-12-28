import 'fake-indexeddb/auto'
import type { Episode, WithSeason } from '@danmaku-anywhere/danmaku-model'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { ManifestRegistry } from '@/background/services/providers/ManifestRegistry'
import { LoggerSymbol } from '@/common/Logger'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { createTestContainer } from '@/tests/createTestContainer'
import { makeEpisode, makeSeason } from '@/tests/factories'
import {
  createFakeAlarmsApi,
  type FakeAlarmsApi,
} from '@/tests/platform/createFakeAlarmsApi'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import type { FakeStorageAreasApi } from '@/tests/platform/createFakeStorageAreasApi'
import { silentLogger } from '@/tests/silentLogger'
import { CommentShareService } from './CommentShareService'

/**
 * The queue against fake storage, alarms and network: what gets queued, how
 * each answer of the endpoint changes the queue and the next try, and that the
 * queue survives a restart and empties when the user turns sharing off.
 */

const ALARM = 'share-comments'
const SECOND = 1000
const MINUTE = 60 * SECOND
const DAY = 24 * 60 * MINUTE
const NOW = new Date('2026-06-01T12:00:00Z').getTime()

type OptionsListener = Parameters<ExtensionOptionsService['onChange']>[0]
type Options = Parameters<OptionsListener>[0]
type Manifests = Awaited<ReturnType<ManifestRegistry['listManifests']>>

let alarms: FakeAlarmsApi
let storage: FakeStorageAreasApi
let answers: (() => Response | Promise<Response>)[]
let requests: { url: string; init: RequestInit }[]

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  alarms = createFakeAlarmsApi()
  storage = installFakePlatform({ alarms }).storage
  answers = []
  requests = []
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    requests.push({ url, init })
    const answer =
      answers.shift() ?? (() => new Response(null, { status: 204 }))
    return answer()
  })
})

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

function answer(status: number, headers?: Record<string, string>) {
  return () => new Response(null, { status, headers })
}

function makeStored(id: number, manifestId = 'tencent'): WithSeason<Episode> {
  return {
    ...makeEpisode({
      id,
      indexedId: `ep-${id}`,
      timeUpdated: NOW,
      comments: [{ p: '1,1,255,someone', m: 'hi' }],
      commentCount: 1,
    }),
    season: makeSeason({ manifestId, title: 'Show' }),
  }
}

function start({ sharing = true, kind = 'preinstalled' as const } = {}) {
  const listeners: OptionsListener[] = []
  const options = { shareComments: sharing }
  const episodes = new Map<number, WithSeason<Episode>>()

  const manifests = ['tencent', 'maccms'].map((id) => ({
    id,
    name: id,
    version: '1.0.0',
    configSchema: undefined,
    kind,
  })) as Manifests

  const service = createTestContainer(
    [backgroundContainerModule],
    [
      {
        identifier: DanmakuService,
        value: {
          filter: async ({ ids }: { ids: number[] }) =>
            ids.flatMap((id) => episodes.get(id) ?? []),
        },
      },
      {
        identifier: ManifestRegistry,
        value: { listManifests: async () => manifests },
      },
      {
        identifier: ExtensionOptionsService,
        value: {
          get: async () => options,
          onChange: (listener: OptionsListener) => listeners.push(listener),
        },
      },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(CommentShareService)
  service.setup()

  return {
    episodes,
    add: async (episode: WithSeason<Episode>, ddpEpisodeId?: number) => {
      episodes.set(episode.id, episode)
      await service.add(episode, ddpEpisodeId)
    },
    setSharing: (value: boolean) => {
      options.shareComments = value
      for (const listener of listeners) {
        listener({ shareComments: value } as Options)
      }
    },
  }
}

async function queued(): Promise<number[]> {
  const { commentShareQueue } = await storage.local.get('commentShareQueue')
  const queue = commentShareQueue as
    | { uploads: { episodeId: number }[] }
    | undefined
  return queue?.uploads.map(({ episodeId }) => episodeId) ?? []
}

async function nextTryIn(): Promise<number | undefined> {
  const alarm = await alarms.get(ALARM)
  return alarm && alarm.scheduledTime - Date.now()
}

/** Moves the clock to the alarm and lets the upload it starts finish. */
async function runAlarm() {
  const alarm = await alarms.get(ALARM)
  if (!alarm) {
    throw new Error('no alarm is set')
  }
  vi.setSystemTime(alarm.scheduledTime)
  alarms.alarms.delete(ALARM)
  await alarms.fire(ALARM)
  await settle()
}

async function settle() {
  await new Promise((resolve) => setTimeout(resolve, 5))
}

describe('what is queued', () => {
  it('queues nothing while sharing is off', async () => {
    const { add } = start({ sharing: false })
    await add(makeStored(1))

    expect(await queued()).toEqual([])
    expect(await alarms.get(ALARM)).toBeUndefined()
  })

  it('queues only sites the endpoint accepts, from built-in sources', async () => {
    const builtIn = start()
    await builtIn.add(makeStored(1, 'maccms'))
    expect(await queued()).toEqual([])

    await builtIn.add(makeStored(2))
    expect(await queued()).toEqual([2])
  })

  it('leaves out a source the user installed under the same id', async () => {
    const { add } = start({ kind: 'user' as never })
    await add(makeStored(1))
    expect(await queued()).toEqual([])
  })

  it('holds an episode once and at most 100 of them', async () => {
    const { add } = start()
    for (let id = 1; id <= 101; id++) {
      await add(makeStored(id))
    }
    await add(makeStored(50))

    const ids = await queued()
    expect(ids).toHaveLength(100)
    expect(ids).not.toContain(1)
    expect(ids.at(-1)).toBe(50)
  })
})

describe('sending', () => {
  it('sends one upload at a time, ten seconds apart', async () => {
    const { add } = start()
    await add(makeStored(1), 123450003)
    await add(makeStored(2))

    await runAlarm()

    expect(requests).toHaveLength(1)
    expect(requests[0].url).toMatch(/\/ddp\/collect\/comments$/)
    expect(requests[0].init).toMatchObject({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
    })
    expect(JSON.parse(String(requests[0].init.body))).toMatchObject({
      episodeId: 'ep-1',
      ddpEpisodeId: 123450003,
      comments: [{ p: '1,1,255', m: 'hi' }],
    })
    expect(await queued()).toEqual([2])
    expect(await nextTryIn()).toBe(10 * SECOND)

    await runAlarm()
    expect(await queued()).toEqual([])
    expect(await alarms.get(ALARM)).toBeUndefined()
  })

  it('starts no second upload while one is on its way', async () => {
    const { add } = start()
    await add(makeStored(1))
    await add(makeStored(2))
    const gate = Promise.withResolvers<Response>()
    answers = [() => gate.promise]

    await runAlarm()
    vi.setSystemTime(Date.now() + DAY)
    await alarms.fire(ALARM)
    await settle()
    expect(requests).toHaveLength(1)

    gate.resolve(new Response(null, { status: 204 }))
    await settle()
    expect(await queued()).toEqual([2])
  })

  it.each([400, 413])('drops an upload answered with %i', async (status) => {
    const { add } = start()
    await add(makeStored(1))
    answers = [answer(status)]

    await runAlarm()

    expect(await queued()).toEqual([])
  })

  it('waits as long as a 429 asks', async () => {
    const { add } = start()
    await add(makeStored(1))
    answers = [answer(429, { 'Retry-After': '120' })]

    await runAlarm()

    expect(await queued()).toEqual([1])
    expect(await nextTryIn()).toBe(2 * MINUTE)
  })

  it.each([
    ['collection is off', answer(410, { 'Retry-After': '86400' })],
    ['the route is missing', answer(404)],
    ['something else answers', answer(200)],
  ])('keeps the queue and waits a day when %s', async (_, respond) => {
    const { add } = start()
    await add(makeStored(1))
    answers = [respond]

    await runAlarm()
    await add(makeStored(2))

    expect(await queued()).toEqual([1, 2])
    expect(await nextTryIn()).toBe(DAY)
  })

  it.each([
    ['a server error', answer(503)],
    ['no connection', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])(
    'retries later and later after %s, other episodes first',
    async (_, respond) => {
      const { add } = start()
      await add(makeStored(1))
      await add(makeStored(2))
      answers = [respond, respond]

      await runAlarm()
      expect(await queued()).toEqual([2, 1])
      expect(await nextTryIn()).toBe(5 * MINUTE)

      await runAlarm()
      expect(await queued()).toEqual([1, 2])
      expect(await nextTryIn()).toBe(10 * MINUTE)

      await runAlarm()
      expect(await queued()).toEqual([2])
      expect(await nextTryIn()).toBe(10 * SECOND)
    }
  )

  it('drops an episode that was deleted or replaced since', async () => {
    const { add, episodes } = start()
    await add(makeStored(1))
    await add(makeStored(2))
    episodes.delete(1)
    episodes.set(2, { ...makeStored(2), timeUpdated: NOW + SECOND })

    await runAlarm()
    await runAlarm()

    expect(requests).toHaveLength(0)
    expect(await queued()).toEqual([])
  })

  it('drops uploads after a week', async () => {
    const { add } = start()
    await add(makeStored(1))
    vi.setSystemTime(NOW + 8 * DAY)
    await add(makeStored(2))
    expect(await queued()).toEqual([2])
  })

  it('goes on after the service worker restarts', async () => {
    const first = start()
    await first.add(makeStored(1))
    alarms.alarms.clear()

    const second = start()
    second.episodes.set(1, makeStored(1))
    await settle()
    await runAlarm()

    expect(await queued()).toEqual([])
    expect(requests.length).toBeGreaterThan(0)
  })
})

describe('turning sharing off', () => {
  it('empties the queue and clears the alarm', async () => {
    const { add, setSharing } = start()
    await add(makeStored(1))

    setSharing(false)
    await settle()

    expect(await queued()).toEqual([])
    expect(await alarms.get(ALARM)).toBeUndefined()

    setSharing(true)
    await settle()
    expect(await queued()).toEqual([])
  })

  it('empties the queue even when sharing is back on by then', async () => {
    const { add, setSharing } = start()
    await add(makeStored(1))

    setSharing(false)
    setSharing(true)
    await settle()

    expect(await queued()).toEqual([])
  })

  it('cancels the upload on its way', async () => {
    const { add, setSharing } = start()
    await add(makeStored(1))
    const gate = Promise.withResolvers<Response>()
    answers = [() => gate.promise]
    await runAlarm()

    setSharing(false)

    expect(requests[0].init.signal?.aborted).toBe(true)
    gate.reject(new DOMException('aborted', 'AbortError'))
    await settle()
    expect(await queued()).toEqual([])
  })
})
