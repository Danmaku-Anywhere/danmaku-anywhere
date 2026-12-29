import type {
  FetchLike,
  ManifestRunner,
  RunOptions,
} from '@danmaku-anywhere/dango'
import {
  type CommentEntity,
  EPISODE_SCHEMA_VERSION,
  SEASON_SCHEMA_VERSION,
} from '@danmaku-anywhere/danmaku-model'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DanmakuFetchByMeta } from '@/common/danmaku/dto'
import type { ILogger } from '@/common/Logger'
import { makeProviderConfig } from '@/tests/factories'
import { makeHttpResponse } from '@/tests/makeHttpResponse'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { silentLogger } from '@/tests/silentLogger'
import {
  MANIFEST_RUN_OPTIONS,
  ManifestProviderService,
} from './ManifestProviderService'
import type { ManifestRegistry } from './ManifestRegistry'
import { SourceCooldownService } from './SourceCooldownService'
import { SourceRequests } from './SourceRequests'

/**
 * Covers ManifestProviderService's host-side responsibilities: applying
 * `stripHtml` + canonical provider fields to search/episodes output and
 * validating danmaku pipeline output against the comment schema before it
 * reaches the caller. Input precedence is exercised via the configValues path.
 */

const RUN_OPTS = expect.objectContaining(MANIFEST_RUN_OPTIONS)

function makeRunner(returns: Record<string, unknown>): ManifestRunner {
  return {
    runSearch: vi.fn(async () => returns.search ?? []),
    runEpisodes: vi.fn(async () => returns.episodes ?? []),
    runDanmaku: vi.fn(async () => returns.danmaku ?? []),
    runSeason: vi.fn(async () => returns.season ?? null),
    runParseUrl: vi.fn(async () => returns.parseUrl ?? null),
    hasSeason: vi.fn(() => 'season' in returns),
    configDefaults: vi.fn(
      () => (returns.configDefaults as Record<string, unknown>) ?? {}
    ),
  } as unknown as ManifestRunner // lint-specs-allow-cast: ManifestRunner (from @danmaku-anywhere/dango) has private fields; double only implements the methods this suite exercises
}

function makeRegistry(runner: ManifestRunner): ManifestRegistry {
  return {
    getRunner: vi.fn<ManifestRegistry['getRunner']>(async () => runner),
  } as unknown as ManifestRegistry // lint-specs-allow-cast: ManifestRegistry has private fields; double only implements getRunner
}

const testConfig = makeProviderConfig({ name: 'Test source' })

function passThroughRequests(
  fetchLike: FetchLike = async () => makeHttpResponse(200)
): SourceRequests {
  return new SourceRequests(testConfig, new SourceCooldownService(), fetchLike)
}

beforeEach(() => {
  installFakePlatform()
})

describe('ManifestProviderService.search', () => {
  it('adds manifestId / providerConfigId / schemaVersion and strips html on titles', async () => {
    const runner = makeRunner({
      search: [
        {
          providerIds: { seasonId: 123 },
          indexedId: '123',
          title: '<em>Frieren</em>',
          type: 'tv',
          imageUrl: 'https://x',
          episodeCount: 28,
          year: 2023,
        },
      ],
    })
    const svc = new ManifestProviderService(
      {
        manifestId: 'bilibili',
        providerConfigId: 'bilibili',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    const result = await svc.search({ keyword: 'frieren' })

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      providerIds: { seasonId: 123 },
      title: 'Frieren',
      manifestId: 'bilibili',
      providerConfigId: 'bilibili',
      schemaVersion: SEASON_SCHEMA_VERSION,
    })
    expect(runner.runSearch).toHaveBeenCalledWith({ q: 'frieren' }, RUN_OPTS)
  })

  it('merges configValues into the search pipeline inputs', async () => {
    const runner = makeRunner({ search: [] })
    const svc = new ManifestProviderService(
      {
        manifestId: 'dandanplay',
        providerConfigId: 'custom-ddp-1',
        configValues: {
          baseUrl: 'https://compat.example',
          authHeaders: [],
        },
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    await svc.search({ keyword: 'x' })

    expect(runner.runSearch).toHaveBeenCalledWith(
      {
        q: 'x',
        baseUrl: 'https://compat.example',
        authHeaders: [],
      },
      RUN_OPTS
    )
  })
})

describe('ManifestProviderService.getSeason', () => {
  it('returns null when the manifest does not declare a season pipeline', async () => {
    const runner = makeRunner({})
    const svc = new ManifestProviderService(
      {
        manifestId: 'tencent',
        providerConfigId: 'tencent',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )
    expect(await svc.getSeason({ cid: 'x' })).toBeNull()
  })

  it('runs the season pipeline and maps to a canonical SeasonInsert', async () => {
    const runner = makeRunner({
      season: {
        providerIds: { seasonId: 41410 },
        indexedId: '41410',
        title: '<b>新标题</b>',
        type: 'tv',
        imageUrl: 'https://x',
        episodeCount: 12,
      },
    })
    const svc = new ManifestProviderService(
      {
        manifestId: 'bilibili',
        providerConfigId: 'bilibili',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )
    const result = await svc.getSeason({ seasonId: 41410 })
    expect(result).toMatchObject({
      providerIds: { seasonId: 41410 },
      title: '新标题',
      manifestId: 'bilibili',
      providerConfigId: 'bilibili',
      schemaVersion: SEASON_SCHEMA_VERSION,
    })
    expect(runner.runSeason).toHaveBeenCalledWith({ seasonId: 41410 }, RUN_OPTS)
  })

  it('returns null when the season pipeline yields null', async () => {
    const runner = makeRunner({ season: null })
    const svc = new ManifestProviderService(
      {
        manifestId: 'bilibili',
        providerConfigId: 'bilibili',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )
    expect(await svc.getSeason({ seasonId: 999 })).toBeNull()
  })
})

describe('ManifestProviderService.getEpisodes', () => {
  it('adds provider / schemaVersion / lastChecked and strips html on titles', async () => {
    const runner = makeRunner({
      episodes: [
        {
          providerIds: { cid: 555 },
          indexedId: '555',
          title: '<b>Episode 1</b>',
        },
      ],
    })
    const svc = new ManifestProviderService(
      {
        manifestId: 'bilibili',
        providerConfigId: 'bilibili',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    const result = await svc.getEpisodes({ seasonId: 123 })

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({
      providerIds: { cid: 555 },
      title: 'Episode 1',
      schemaVersion: EPISODE_SCHEMA_VERSION,
    })
    expect(typeof result[0].lastChecked).toBe('number')
    expect(runner.runEpisodes).toHaveBeenCalledWith({ seasonId: 123 }, RUN_OPTS)
  })
})

describe('ManifestProviderService.getDanmaku', () => {
  function makeRequest(
    providerIds: Record<string, unknown>
  ): DanmakuFetchByMeta {
    return {
      type: 'by-meta',
      meta: {
        season: {} as DanmakuFetchByMeta['meta']['season'],
        providerIds,
        title: 'x',
        indexedId: 'x',
        seasonId: 1,
        schemaVersion: EPISODE_SCHEMA_VERSION,
        lastChecked: 0,
      },
    }
  }

  function makeDanmakuService(danmaku: unknown): {
    svc: ManifestProviderService
    warn: ReturnType<typeof vi.fn>
  } {
    const warn = vi.fn()
    const logger = { ...silentLogger, warn } satisfies ILogger
    const svc = new ManifestProviderService(
      {
        manifestId: 'dandanplay',
        providerConfigId: 'dandanplay',
      },
      makeRegistry(makeRunner({ danmaku })),
      logger,
      passThroughRequests()
    )
    return { svc, warn }
  }

  it('returns the danmaku pipeline output when it is comment-shaped', async () => {
    const raw: CommentEntity[] = [{ cid: 1, p: '1,1,16777215', m: 'hi' }]
    const runner = makeRunner({ danmaku: raw })
    const svc = new ManifestProviderService(
      {
        manifestId: 'dandanplay',
        providerConfigId: 'dandanplay',
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    const result = await svc.getDanmaku(makeRequest({ episodeId: 42 }))

    expect(result).toEqual({ comments: raw, complete: true })
    expect(runner.runDanmaku).toHaveBeenCalledWith(
      { episodeId: 42 },
      expect.objectContaining({
        allowPrivateHosts: true,
        continueOnError: true,
      })
    )
  })

  it('drops a comment missing its text and keeps the rest', async () => {
    const { svc, warn } = makeDanmakuService([
      { p: '1,1,16777215', m: 'hi' },
      { p: '2,1,16777215' },
      { p: '3,1,16777215', m: 'bye' },
    ])

    const result = await svc.getDanmaku(makeRequest({ episodeId: 42 }))

    expect(result.comments).toEqual([
      { p: '1,1,16777215', m: 'hi' },
      { p: '3,1,16777215', m: 'bye' },
    ])
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/Dropped 1 malformed comment\(s\).*m: /)
    )
  })

  it('drops a comment whose options the renderer cannot parse', async () => {
    const { svc } = makeDanmakuService([
      { p: '1,1,16777215', m: 'hi' },
      { p: 'garbage', m: 'never renders' },
    ])

    const result = await svc.getDanmaku(makeRequest({ episodeId: 42 }))

    expect(result.comments).toEqual([{ p: '1,1,16777215', m: 'hi' }])
  })

  it('keeps an empty result empty instead of failing', async () => {
    const { svc, warn } = makeDanmakuService([])

    expect(await svc.getDanmaku(makeRequest({ episodeId: 42 }))).toEqual({
      comments: [],
      complete: true,
    })
    expect(warn).not.toHaveBeenCalled()
  })

  it('says so when a request failed and only some comments came back', async () => {
    const runner = makeRunner({})
    vi.mocked(runner.runDanmaku).mockImplementation(
      async (_inputs, options?: RunOptions) => {
        await options?.fetcher?.('https://source.example/segment/1')
        return [{ p: '1,1,16777215', m: 'hi' }]
      }
    )
    const svc = new ManifestProviderService(
      { manifestId: 'dandanplay', providerConfigId: 'dandanplay' },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests(async () => makeHttpResponse(503))
    )

    expect(await svc.getDanmaku(makeRequest({ episodeId: 42 }))).toEqual({
      comments: [{ p: '1,1,16777215', m: 'hi' }],
      complete: false,
    })
  })

  it('reports the failure when the list is empty because a request failed', async () => {
    const runner = makeRunner({})
    vi.mocked(runner.runDanmaku).mockImplementation(
      async (_inputs, options?: RunOptions) => {
        await options?.fetcher?.('https://source.example/segment/1')
        return []
      }
    )
    const svc = new ManifestProviderService(
      { manifestId: 'dandanplay', providerConfigId: 'dandanplay' },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests(async () => makeHttpResponse(503))
    )

    await expect(
      svc.getDanmaku(makeRequest({ episodeId: 42 }))
    ).rejects.toThrow('503')
  })

  it('throws when the pipeline emits something that is not an array', async () => {
    const { svc } = makeDanmakuService({ comments: [] })

    await expect(
      svc.getDanmaku(makeRequest({ episodeId: 42 }))
    ).rejects.toThrow(
      'Danmaku output from manifest dandanplay is not an array, got object'
    )
  })

  it('throws when every comment in a non-empty batch is malformed', async () => {
    const { svc } = makeDanmakuService([{}, { p: 1 }])

    await expect(
      svc.getDanmaku(makeRequest({ episodeId: 42 }))
    ).rejects.toThrow(/Every comment from manifest dandanplay was malformed/)
  })
})

describe('ManifestProviderService.parseUrl', () => {
  it('passes the private-host opt-in to the parseUrl pipeline', async () => {
    const runner = makeRunner({
      parseUrl: {
        seasonInsert: {
          providerIds: { seasonId: 1 },
          indexedId: '1',
          title: 'S',
          type: 'tv',
        },
        episodeMeta: {
          providerIds: { cid: 2 },
          indexedId: '2',
          title: 'E',
        },
      },
    })
    const svc = new ManifestProviderService(
      {
        manifestId: 'dandanplay',
        providerConfigId: 'custom-ddp-1',
        configValues: { baseUrl: 'https://my-server/api' },
      },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    const result = await svc.parseUrl('https://local.example/v/1')

    expect(runner.runParseUrl).toHaveBeenCalledWith(
      'https://local.example/v/1',
      undefined,
      expect.objectContaining({ allowPrivateHosts: true })
    )
    expect(result?.seasonInsert).toMatchObject({
      manifestId: 'dandanplay',
      providerConfigId: 'custom-ddp-1',
    })
  })

  it('throws when the link matches but no episode resolves', async () => {
    const runner = makeRunner({
      parseUrl: {
        seasonInsert: {
          providerIds: { seasonId: 1 },
          indexedId: '1',
          title: 'S',
          type: 'tv',
        },
      },
    })
    const svc = new ManifestProviderService(
      { manifestId: 'dandanplay', providerConfigId: 'dandanplay' },
      makeRegistry(runner),
      silentLogger,
      passThroughRequests()
    )

    await expect(svc.parseUrl('https://local.example/v/1')).rejects.toThrow(
      'Could not resolve episode for url: https://local.example/v/1'
    )
  })
})
