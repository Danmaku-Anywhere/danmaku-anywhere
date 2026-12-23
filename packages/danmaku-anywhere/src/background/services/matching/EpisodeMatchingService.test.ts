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
  const mappingMatch = vi.fn(
    async (): Promise<MatchEpisodeResult | null> => null
  )
  const searchMatch = vi.fn(
    async (): Promise<MatchEpisodeResult | null> => searched
  )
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

const PROPOSED = {
  providerConfigId: 'p1',
  seasonId: 8,
  via: 'auto-search',
} as const

function saveOf(result: MatchEpisodeResult) {
  return result.status === 'success' ? result.metadata.save : undefined
}

describe('EpisodeMatchingService', () => {
  it('hands the saved mapping to the strategies', async () => {
    const mapping = saved()
    const { service, mappingMatch } = build(mapping)

    await service.findMatchingEpisodes(input())

    expect(mappingMatch).toHaveBeenCalledWith(input(), mapping)
  })

  it('asks to save a found link against the version of the row it read', async () => {
    const mapping = saved()
    const { service } = build(mapping)

    const result = await service.findMatchingEpisodes(input())

    expect(saveOf(result)).toEqual({
      kind: 'link',
      link: PROPOSED,
      expectedVersion: mapping.updatedAt,
    })
  })

  it('asks to save a found link as new when there is no row', async () => {
    const { service } = build(undefined)

    const result = await service.findMatchingEpisodes(input())

    expect(saveOf(result)).toEqual({
      kind: 'link',
      link: PROPOSED,
      expectedVersion: null,
    })
  })

  it('asks only for a sighting when the saved mapping matched', async () => {
    const mapping = saved()
    const { service, mappingMatch } = build(mapping)
    mappingMatch.mockResolvedValue({
      status: 'success',
      data: makeEpisode(),
      metadata: { strategy: 'mapping' },
    })

    const result = await service.findMatchingEpisodes(input())

    expect(saveOf(result)).toEqual({
      kind: 'sighting',
      expectedVersion: mapping.updatedAt,
    })
  })

  it('asks to save nothing for a match that found no link', async () => {
    const { service, searchMatch } = build(undefined)
    searchMatch.mockResolvedValue({
      status: 'success',
      data: makeEpisode(),
      metadata: { strategy: 'local' },
    })

    const result = await service.findMatchingEpisodes(input())

    expect(saveOf(result)).toBe(undefined)
  })

  it('goes straight to a picked season, whatever is saved', async () => {
    const { service, matchPicked, mappingMatch, searchMatch } = build(saved())

    await service.findMatchingEpisodes(input({ seasonId: 42 }))

    expect(matchPicked).toHaveBeenCalledWith(42, input({ seasonId: 42 }))
    expect(mappingMatch).not.toHaveBeenCalled()
    expect(searchMatch).not.toHaveBeenCalled()
  })

  it('ignores a mapping saved for another year and saves nothing over it', async () => {
    const { service, mappingMatch } = build(saved(2019))

    const result = await service.findMatchingEpisodes(input({ year: 2024 }))

    expect(mappingMatch).toHaveBeenCalledWith(input({ year: 2024 }), undefined)
    expect(result.status).toBe('success')
    expect(saveOf(result)).toBe(undefined)
  })

  it('saves a season picked on another year of the title', async () => {
    const mapping = saved(2019)
    const { service } = build(mapping)

    const result = await service.findMatchingEpisodes(
      input({ year: 2024, seasonId: 42 })
    )

    expect(saveOf(result)).toEqual({
      kind: 'link',
      link: PROPOSED,
      expectedVersion: mapping.updatedAt,
    })
  })

  it('saves the link when the page names no year', async () => {
    const { service } = build(saved(2019))

    const result = await service.findMatchingEpisodes(input())

    expect(saveOf(result)).toMatchObject({ kind: 'link', link: PROPOSED })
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
