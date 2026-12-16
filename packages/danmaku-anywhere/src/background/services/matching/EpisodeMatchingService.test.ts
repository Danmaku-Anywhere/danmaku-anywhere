import type { EpisodeMeta, Season } from '@danmaku-anywhere/danmaku-model'
import { toIdentity } from '@danmaku-anywhere/media-title'
import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import { SourceCapabilityService } from '@/background/services/providers/SourceCapabilityService'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import { LoggerSymbol } from '@/common/Logger'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { TitleMapping } from '@/common/titleMapping/TitleMapping'
import { createTestContainer } from '@/tests/createTestContainer'
import { makeEpisode, makeProviderConfig, makeSeason } from '@/tests/factories'
import { silentLogger } from '@/tests/silentLogger'
import { EpisodeMatchingService } from './EpisodeMatchingService'
import { EpisodeResolutionService } from './EpisodeResolutionService'
import { LocalMatchingStrategy } from './strategies/LocalMatchingStrategy'
import { MappingMatchingStrategy } from './strategies/MappingMatchingStrategy'
import { SearchMatchingStrategy } from './strategies/SearchMatchingStrategy'

/**
 * Matching reads the saved mapping for the page's identity and hands it to
 * each strategy. A season the user picked is binding and skips the
 * strategies, a mapping saved for another year is ignored and only a
 * picked season may replace it, and a season resolves an unnumbered page only when it has a
 * single episode.
 */

const identity = toIdentity({ title: 'Show', season: { kind: 'number', n: 2 } })

function saved(year?: number) {
  return TitleMapping.create({
    identity,
    displayTitle: 'Show',
    year,
    origin: 'auto',
    now: 1000,
  }).withLink('p1', 7, 'auto-search', 2000)
}

const searched: MatchEpisodeResult = {
  status: 'success',
  data: makeEpisode(),
  metadata: {
    strategy: 'search',
    proposal: { providerConfigId: 'p1', seasonId: 8, via: 'auto-search' },
  },
}

function build(mapping: TitleMapping | undefined) {
  const mappingMatch = vi.fn(async () => null)
  const searchMatch = vi.fn(async () => searched)
  const matchPicked = vi.fn(async () => searched)
  const service = createTestContainer(
    [backgroundContainerModule],
    [
      { identifier: TitleMappingService, value: { get: async () => mapping } },
      {
        identifier: LocalMatchingStrategy,
        value: { name: 'local', match: async () => null },
      },
      {
        identifier: MappingMatchingStrategy,
        value: { name: 'mapping', match: mappingMatch, matchPicked },
      },
      {
        identifier: SearchMatchingStrategy,
        value: { name: 'search', match: searchMatch },
      },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(EpisodeMatchingService)
  return { service, mappingMatch, searchMatch, matchPicked }
}

function input(overrides: Partial<MatchEpisodeInput> = {}): MatchEpisodeInput {
  return { identity, title: 'Show', episodeNumber: 3, ...overrides }
}

describe('EpisodeMatchingService', () => {
  it('hands the saved mapping to the strategies and reports its version', async () => {
    const mapping = saved()
    const { service, mappingMatch } = build(mapping)

    const result = await service.findMatchingEpisodes(input())

    expect(mappingMatch).toHaveBeenCalledWith(input(), mapping)
    expect(result.status === 'success' && result.metadata.mappingVersion).toBe(
      mapping.updatedAt
    )
  })

  it('goes straight to a picked season, whatever is saved', async () => {
    const { service, matchPicked, mappingMatch, searchMatch } = build(saved())

    await service.findMatchingEpisodes(input({ seasonId: 42 }))

    expect(matchPicked).toHaveBeenCalledWith(42, input({ seasonId: 42 }))
    expect(mappingMatch).not.toHaveBeenCalled()
    expect(searchMatch).not.toHaveBeenCalled()
  })

  it('ignores a mapping saved for another year and proposes nothing over it', async () => {
    const { service, mappingMatch } = build(saved(2019))

    const result = await service.findMatchingEpisodes(input({ year: 2024 }))

    expect(mappingMatch).toHaveBeenCalledWith(input({ year: 2024 }), undefined)
    expect(result.status).toBe('success')
    expect(result.status === 'success' && result.metadata.proposal).toBe(
      undefined
    )
  })

  it('keeps the proposal for a season picked on another year of the title', async () => {
    const { service } = build(saved(2019))

    const result = await service.findMatchingEpisodes(
      input({ year: 2024, seasonId: 42 })
    )

    expect(result.status === 'success' && result.metadata.proposal).toEqual(
      searched.status === 'success' && searched.metadata.proposal
    )
  })

  it('keeps the proposal when the page names no year', async () => {
    const { service } = build(saved(2019))

    const result = await service.findMatchingEpisodes(input())

    expect(result.status === 'success' && result.metadata.proposal).toEqual(
      searched.status === 'success' && searched.metadata.proposal
    )
  })
})

describe('EpisodeResolutionService.match', () => {
  function resolver(episodes: Omit<EpisodeMeta, 'seasonId'>[]) {
    const findEpisode = vi.fn(async (season: Season, episode: number) => ({
      title: `${season.title} ${episode}`,
      season,
    }))
    const config = makeProviderConfig()
    const service = createTestContainer(
      [backgroundContainerModule],
      [
        {
          identifier: ProviderConfigService,
          value: { getAll: async () => [config] },
        },
        {
          identifier: SourceCapabilityService,
          value: {
            sourceProvider: async () => ({
              findEpisode,
              getEpisodes: async () => episodes,
            }),
          },
        },
      ]
    ).get(EpisodeResolutionService)
    const season = makeSeason({ id: 5, providerConfigId: config.id })
    return { service, findEpisode, season }
  }

  function episode(
    title: string,
    episodeNumber: number
  ): Omit<EpisodeMeta, 'seasonId'> {
    return {
      title,
      episodeNumber,
      indexedId: title,
      providerIds: {},
      schemaVersion: 4,
      lastChecked: 0,
    }
  }

  it('resolves an unnumbered page to the only episode, whatever its number', async () => {
    const { service, season } = resolver([episode('Movie', 3)])

    const result = await service.match(season, undefined, {
      strategy: 'mapping',
    })

    expect(result).toMatchObject({
      status: 'success',
      data: { title: 'Movie', seasonId: 5 },
    })
  })

  it('finds nothing for an unnumbered page in a longer season', async () => {
    const { service, findEpisode, season } = resolver([
      episode('One', 1),
      episode('Two', 2),
    ])

    const result = await service.match(season, undefined, {
      strategy: 'mapping',
    })

    expect(result).toMatchObject({ status: 'notFound' })
    expect(findEpisode).not.toHaveBeenCalled()
  })
})
