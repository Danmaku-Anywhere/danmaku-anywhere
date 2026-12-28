import 'fake-indexeddb/auto'
import {
  type CommentEntity,
  EPISODE_SCHEMA_VERSION,
} from '@danmaku-anywhere/danmaku-model'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import { DANMAKU_DB_NAME, DanmakuAnywhereDb } from '@/common/db/db'
import { LoggerSymbol } from '@/common/Logger'
import { PROXY_DDP_BASE_URL } from '@/common/options/providerConfig/constant'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { ReadinessService } from '@/common/options/readinessService/ReadinessService'
import { capabilitiesFromManifest } from '@/common/providers/sourceCapabilities'
import { SourceError } from '@/common/providers/SourceError'
import { SeasonMap } from '@/common/seasonMap/SeasonMap'
import { createTestContainer } from '@/tests/createTestContainer'
import { makeProviderConfig, makeSeasonInsert } from '@/tests/factories'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { silentLogger } from '@/tests/silentLogger'
import { findEpisodeByNumber } from '../providers/common/findEpisodeByNumber'
import type { SourceProvider } from '../providers/IDanmakuProvider'
import { DanmakuProviderFactory } from '../providers/ProviderFactory'
import { SourceCooldownService } from '../providers/SourceCooldownService'
import { CommentShareService } from '../sharing/CommentShareService'
import { EpisodeMatchingService } from './EpisodeMatchingService'
import { MAX_SOURCES_ASKED } from './SourceMatchingService'

/**
 * Automatic matching over several enabled sources, with the real matching,
 * storage and cooldown services and only the sources themselves faked. Each
 * source runs in list order until one has comments; the log records every
 * request a source receives, in order.
 */

interface FakeSource {
  // Titles the search returns, with the season's year.
  shows?: { title: string; year?: number }[]
  episodes?: number[]
  comments?: number | Error | Promise<void>
  search?: Error | Promise<void>
}

function makeComments(count: number): CommentEntity[] {
  return Array.from({ length: count }, (_, index) => ({
    p: `${index},1,16777215`,
    m: `comment ${index}`,
  }))
}

type FakeProvider = Pick<
  SourceProvider,
  'getStatus' | 'search' | 'findEpisode' | 'getDanmaku'
>

function makeProvider(
  config: ProviderConfig,
  source: FakeSource,
  log: string[]
): FakeProvider {
  return {
    getStatus: async () => ({
      status: 'available',
      capabilities: capabilitiesFromManifest({
        search: {},
        episodes: {},
        danmaku: {},
      }),
    }),
    search: async () => {
      log.push(`${config.id} search`)
      if (source.search instanceof Error) {
        throw source.search
      }
      await source.search
      return (source.shows ?? [{ title: 'Show' }]).map(({ title, year }) =>
        makeSeasonInsert({
          title,
          year,
          indexedId: `${title} ${year}`,
          manifestId: config.manifestId,
          providerConfigId: config.id,
          type: 'tvseries',
        })
      )
    },
    findEpisode: async (season, episodeNumber) => {
      log.push(`${config.id} episodes`)
      const episode = findEpisodeByNumber(
        (source.episodes ?? [1, 2, 3]).map((number) => ({
          title: `${config.id} episode ${number}`,
          episodeNumber: number,
          indexedId: `episode-${number}`,
          providerIds: { episodeId: 1000 + number },
          schemaVersion: EPISODE_SCHEMA_VERSION,
          lastChecked: 0,
        })),
        episodeNumber
      )
      return episode ? { ...episode, seasonId: season.id, season } : null
    },
    getDanmaku: async (_request, signal) => {
      log.push(`${config.id} danmaku`)
      const { comments = 5 } = source
      if (comments instanceof Error) {
        throw comments
      }
      if (typeof comments !== 'number') {
        await comments
        signal?.throwIfAborted()
        return { comments: makeComments(5), complete: true }
      }
      return { comments: makeComments(comments), complete: true }
    },
  }
}

async function build(
  sources: Record<string, FakeSource>,
  overrides: Record<string, Partial<ProviderConfig>> = {}
) {
  const configs = Object.keys(sources).map((id) =>
    makeProviderConfig({
      id,
      name: id,
      manifestId: `manifest-${id}`,
      ...overrides[id],
    })
  )
  const shared: (number | undefined)[] = []
  const log: string[] = []
  const container = createTestContainer(
    [backgroundContainerModule],
    [
      { identifier: LoggerSymbol, value: silentLogger },
      {
        identifier: CommentShareService,
        value: {
          add: async (_episode: unknown, ddpEpisodeId?: number) => {
            shared.push(ddpEpisodeId)
          },
        },
      },
      {
        identifier: ReadinessService,
        value: { waitUntilReady: async () => undefined },
      },
      {
        identifier: ProviderConfigService,
        value: { getAll: async () => configs },
      },
      {
        identifier: DanmakuProviderFactory,
        value: {
          create: (config: ProviderConfig) =>
            makeProvider(config, sources[config.id], log),
        },
      },
    ]
  )
  db = container.get(DanmakuAnywhereDb)
  await db.open()
  const mappings = container.get(TitleMappingService)
  return {
    log,
    shared,
    sources,
    service: container.get(EpisodeMatchingService),
    cooldowns: container.get(SourceCooldownService),
    configOf: (id: string) => makeProviderConfig({ id }),
    mappedSources: async () => {
      const mapping = await mappings.get('Show')
      return configs
        .filter(({ id }) => mapping?.getSeasonId(id) !== undefined)
        .map(({ id }) => id)
    },
    addSeason: async (id: string, title: string, mapKey?: string) => {
      const season = await container.get(SeasonService).upsert(
        makeSeasonInsert({
          title,
          indexedId: title,
          manifestId: `manifest-${id}`,
          providerConfigId: id,
        })
      )
      if (mapKey) {
        await mappings.add(SeasonMap.fromSeason(mapKey, season))
      }
      return season
    },
  }
}

let db: DanmakuAnywhereDb | undefined

beforeEach(async () => {
  installFakePlatform()
  await Dexie.delete(DANMAKU_DB_NAME)
})

afterEach(async () => {
  db?.close()
  await Dexie.delete(DANMAKU_DB_NAME)
})

function input(overrides: Partial<MatchEpisodeInput> = {}): MatchEpisodeInput {
  return { mapKey: 'Show', title: 'Show', episodeNumber: 2, ...overrides }
}

function outcome(result: MatchEpisodeResult) {
  if (result.status === 'success') {
    return {
      from: result.metadata.providerConfig?.id,
      title: result.data.title,
      attempts: result.metadata.attempts,
    }
  }
  if (result.status === 'notFound') {
    return { attempts: result.attempts }
  }
  return { choices: result.data.map(({ title }) => title) }
}

describe('EpisodeMatchingService over several sources', () => {
  it('asks a source first again after it refused only one request', async () => {
    const refused = new SourceError('requestRefused', 'refused', 'a')
    const { service, sources } = await build({
      a: { comments: refused },
      b: {},
    })

    expect(outcome(await service.findMatchingEpisodes(input()))).toMatchObject({
      from: 'b',
      attempts: [{ providerConfigId: 'a', reason: 'refused' }],
    })

    sources.a.comments = 5
    const next = await service.findMatchingEpisodes(input({ episodeNumber: 3 }))
    expect(outcome(next)).toMatchObject({ from: 'a', attempts: [] })
  })

  it('stops at the first source that has comments', async () => {
    const { service, log } = await build({ a: {}, b: {} })

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toEqual({
      from: 'a',
      title: 'a episode 2',
      attempts: [],
    })
    expect(log).toEqual(['a search', 'a episodes', 'a danmaku'])
  })

  it.each<[string, FakeSource, string]>([
    ['has no match', { shows: [] }, 'noMatch'],
    ['lacks the episode', { episodes: [1] }, 'noEpisode'],
    ['has 0 comments', { comments: 0 }, 'noComments'],
    [
      'cannot be reached',
      { search: new Error('HTTP 503 for https://a.example/') },
      'unreachable',
    ],
    ['breaks', { comments: new Error('bad output') }, 'failed'],
  ])('tries the next source when one %s', async (_name, source, reason) => {
    const { service } = await build({ a: source, b: {} })

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toEqual({
      from: 'b',
      title: 'b episode 2',
      attempts: [{ providerConfigId: 'a', reason }],
    })
  })

  it('sends nothing to a source that is still cooling down', async () => {
    const { service, log, cooldowns, configOf } = await build({ a: {}, b: {} })
    const retryAt = await cooldowns.start(configOf('a'), '60')

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toMatchObject({
      from: 'b',
      attempts: [{ providerConfigId: 'a', reason: 'busy', retryAt }],
    })
    expect(log.filter((line) => line.startsWith('a'))).toEqual([])
  })

  it('gives every reason when nothing worked', async () => {
    const { service } = await build({ a: { shows: [] }, b: { comments: 0 } })

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toEqual({
      attempts: [
        { providerConfigId: 'a', reason: 'noMatch' },
        { providerConfigId: 'b', reason: 'noComments' },
      ],
    })
  })

  it('asks a bounded number of sources', async () => {
    const ids = ['a', 'b', 'c', 'd', 'e', 'f']
    const { service, log } = await build(
      Object.fromEntries(ids.map((id) => [id, { shows: [] }]))
    )

    await service.findMatchingEpisodes(input())

    expect(log).toEqual(
      ids.slice(0, MAX_SOURCES_ASKED).map((id) => `${id} search`)
    )
  })

  it('does not take a different show from a later source', async () => {
    const { service } = await build({
      a: { shows: [] },
      b: { shows: [{ title: 'Show: Another Story' }] },
    })

    const result = await service.findMatchingEpisodes(input())

    expect(result.status).toBe('notFound')
  })

  it('does not take a remake that an earlier source tells apart by year', async () => {
    const { service } = await build({
      a: { shows: [{ title: 'Show', year: 2011 }], comments: 0 },
      b: { shows: [{ title: 'Show', year: 2025 }] },
    })

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toEqual({ choices: ['Show'] })
  })

  it('asks the user only after the remaining sources had nothing', async () => {
    const twins = [
      { title: 'Show', year: 2011 },
      { title: 'Show', year: 2025 },
    ]
    const first = await build({ a: { shows: [] }, b: { shows: twins }, c: {} })
    expect(
      outcome(await first.service.findMatchingEpisodes(input()))
    ).toMatchObject({ from: 'c' })
  })

  it('lets the user choose when the first source has several results', async () => {
    const { service, log } = await build({
      a: { shows: [{ title: 'Show' }, { title: 'Show: Movie' }] },
      b: {},
    })

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toEqual({ choices: ['Show', 'Show: Movie'] })
    expect(log).toEqual(['a search'])
  })

  it('never maps the title to a fallback source', async () => {
    const { service, mappedSources } = await build({
      a: { comments: 0 },
      b: {},
    })

    await service.findMatchingEpisodes(input())

    expect(await mappedSources()).toEqual(['a'])
  })

  it('keeps a mapping the user made when that source fails', async () => {
    const { service, addSeason, mappedSources, log } = await build({
      a: {},
      b: { comments: 0 },
    })
    await addSeason('b', 'Show', 'Show')

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toMatchObject({ from: 'a' })
    expect(log.slice(0, 2)).toEqual(['b episodes', 'b danmaku'])
    expect(await mappedSources()).toEqual(['b'])
  })

  it('looks for the season the user mapped, not the one the page suggests', async () => {
    const { service, addSeason } = await build({
      a: { comments: 0 },
      b: { shows: [{ title: 'Show' }] },
      c: { shows: [{ title: 'Show' }, { title: 'Show S2' }] },
    })
    await addSeason('a', 'Show 第二季', 'Show')

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toMatchObject({
      from: 'c',
      attempts: [
        { providerConfigId: 'a', reason: 'noComments' },
        { providerConfigId: 'b', reason: 'noMatch' },
      ],
    })
    expect(
      result.status === 'success' &&
        'season' in result.data &&
        result.data.season.title
    ).toBe('Show S2')
  })

  it('uses the season the user just picked and remembers it', async () => {
    const { service, addSeason, mappedSources } = await build({ a: {}, b: {} })
    const season = await addSeason('b', 'Picked')

    const result = await service.findMatchingEpisodes(
      input({ seasonId: season.id })
    )

    expect(outcome(result)).toMatchObject({ from: 'b', attempts: [] })
    expect(await mappedSources()).toEqual(['b'])
  })

  it('answers from stored comments without a request', async () => {
    const { service, log, sources, cooldowns, configOf } = await build({
      a: { shows: [] },
      b: {},
    })
    await service.findMatchingEpisodes(input())
    log.length = 0
    sources.b.search = new Error('should not be asked')
    await cooldowns.start(configOf('b'))

    const result = await service.findMatchingEpisodes(input())

    expect(outcome(result)).toMatchObject({ from: 'b', title: 'b episode 2' })
    expect(log).toEqual(['a search'])
  })
})

describe('EpisodeMatchingService runs per tab', () => {
  const TAB = 7

  it('joins the match already running for the same episode', async () => {
    const { service, log } = await build({ a: {} })

    const results = await Promise.all([
      service.findMatchingEpisodes(input(), TAB),
      service.findMatchingEpisodes(input(), TAB),
    ])

    expect(results[1]).toBe(results[0])
    expect(log).toEqual(['a search', 'a episodes', 'a danmaku'])
  })

  it('stops asking sources once the tab moved to another episode', async () => {
    const gate = Promise.withResolvers<void>()
    const { service, log } = await build({
      a: { search: gate.promise, shows: [] },
      b: {},
    })

    const older = service.findMatchingEpisodes(input(), TAB)
    await vi.waitFor(() => expect(log).toEqual(['a search']))
    const newer = service.findMatchingEpisodes(input({ episodeNumber: 3 }), TAB)
    gate.resolve()

    expect((await older).status).toBe('notFound')
    expect(outcome(await newer)).toMatchObject({ title: 'b episode 3' })
    expect(log.filter((line) => line === 'b search')).toHaveLength(1)
  })

  it('cancels a download when the tab moves on', async () => {
    const gate = Promise.withResolvers<void>()
    const { service, log } = await build({
      a: { comments: gate.promise },
      b: {},
    })

    const older = service.findMatchingEpisodes(input(), TAB)
    await vi.waitFor(() => expect(log).toContain('a danmaku'))
    const newer = service.findMatchingEpisodes(input({ episodeNumber: 3 }), TAB)
    gate.resolve()

    expect((await older).status).toBe('notFound')
    expect(outcome(await newer)).toMatchObject({ title: 'a episode 3' })
    expect(log).not.toContain('b search')
  })

  it('runs again once the last match has finished', async () => {
    const { service, log } = await build({ a: { shows: [] } })

    await service.findMatchingEpisodes(input(), TAB)
    await service.findMatchingEpisodes(input(), TAB)

    expect(log).toEqual(['a search', 'a search'])
  })
})

describe('the DanDanPlay episode passed on with a fallback download', () => {
  const ddp = {
    a: {
      manifestId: 'dandanplay',
      configValues: { baseUrl: PROXY_DDP_BASE_URL },
    },
  }
  const refused = new SourceError('requestRefused', 'refused', 'a')

  async function shareAfter(
    first: FakeSource,
    overrides: Record<string, Partial<ProviderConfig>> = ddp,
    second: FakeSource = {}
  ) {
    const { service, shared } = await build({ a: first, b: second }, overrides)
    const result = await service.findMatchingEpisodes(input())
    expect(outcome(result)).toMatchObject({ from: 'b' })
    return shared
  }

  it.each([
    ['refused', refused],
    ['empty', 0],
  ])('is the one whose comments were %s', async (_, comments) => {
    expect(await shareAfter({ comments })).toEqual([1002])
  })

  it.each<[string, FakeSource]>([
    ['the episode was not found', { episodes: [1] }],
    ['the show was not found', { shows: [] }],
    ['the comment call failed', { comments: new Error('HTTP 503') }],
    [
      'the loosely matched show is another season',
      { comments: refused, shows: [{ title: 'Show S2' }] },
    ],
  ])('is left out when %s', async (_, first) => {
    expect(await shareAfter(first)).toEqual([undefined])
  })

  it('is left out when the years are too far apart', async () => {
    const { service, shared } = await build(
      {
        a: { comments: refused, shows: [{ title: 'Show', year: 2011 }] },
        b: { shows: [{ title: 'Show', year: 2023 }] },
      },
      ddp
    )
    await service.findMatchingEpisodes(input())
    expect(shared).toEqual([])
  })

  it('is left out for another server with the same API', async () => {
    const custom = {
      a: {
        manifestId: 'dandanplay',
        configValues: { baseUrl: 'https://comments.example' },
      },
    }
    expect(await shareAfter({ comments: refused }, custom)).toEqual([undefined])
  })

  it('is left out when the first source has the comments itself', async () => {
    const { service, shared } = await build({ a: {}, b: {} }, ddp)
    await service.findMatchingEpisodes(input())
    expect(shared).toEqual([undefined])
  })
})
