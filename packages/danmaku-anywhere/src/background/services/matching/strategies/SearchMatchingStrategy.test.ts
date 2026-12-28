import type { SeasonInsert } from '@danmaku-anywhere/danmaku-model'
import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import { SourceCapabilityService } from '@/background/services/providers/SourceCapabilityService'
import type { MatchEpisodeInput } from '@/common/anime/dto'
import { LoggerSymbol } from '@/common/Logger'
import type { SeasonMap } from '@/common/seasonMap/SeasonMap'
import { createTestContainer } from '@/tests/createTestContainer'
import { makeProviderConfig, makeSeasonInsert } from '@/tests/factories'
import { silentLogger } from '@/tests/silentLogger'
import {
  SearchMatchingStrategy,
  type SeasonSearch,
} from './SearchMatchingStrategy'

/**
 * Search matching sends the bare show title as the keyword and uses the
 * season the page parser found to pick among the results: exactly one result
 * on that season is mapped, otherwise the user disambiguates with the season's
 * results listed first. Among several results on the season, a
 * TV entry wins over movies and OVAs, and a result with fewer episodes than
 * the page's episode is ruled out. When nothing is on the season, the search
 * runs again with the season in the keyword. Without a season the
 * single-result auto-map behaves as before. A fallback source takes only a
 * certain match and never saves a mapping.
 */

const providerConfig = makeProviderConfig()

function insert(
  title: string,
  overrides: Partial<SeasonInsert> = {}
): SeasonInsert {
  return makeSeasonInsert({ title, indexedId: title, ...overrides })
}

function build(
  results: SeasonInsert[],
  seasonKeywordResults: SeasonInsert[] | Error = []
) {
  const search = vi.fn(async ({ keyword }: { keyword: string }) => {
    if (keyword === 'Show') {
      return results
    }
    if (seasonKeywordResults instanceof Error) {
      throw seasonKeywordResults
    }
    return seasonKeywordResults
  })
  const add = vi.fn(async (_map: SeasonMap) => undefined)

  const sourceCapabilities = {
    searchProvider: async () => ({ search }),
  }
  const seasonService = {
    bulkUpsert: async (inserts: SeasonInsert[]) =>
      inserts.map((item, index) => ({
        ...item,
        id: index + 1,
        version: 1,
        timeUpdated: 0,
      })),
  }

  const strategy = createTestContainer(
    [backgroundContainerModule],
    [
      { identifier: SourceCapabilityService, value: sourceCapabilities },
      { identifier: SeasonService, value: seasonService },
      { identifier: TitleMappingService, value: { add } },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(SearchMatchingStrategy)
  return { strategy, search, add }
}

function input(overrides: Partial<MatchEpisodeInput> = {}): MatchEpisodeInput {
  return {
    mapKey: 'Show S2',
    title: 'Show',
    episodeNumber: 3,
    seasonDecorator: 'S2',
    ...overrides,
  }
}

function titles(result: SeasonSearch) {
  if (result.status !== 'ambiguous') {
    throw new Error(`expected ambiguous, got ${result.status}`)
  }
  return result.seasons.map((season) => season.title)
}

describe('SearchMatchingStrategy', () => {
  it('searches with the bare title, never a season suffix', async () => {
    const { strategy, search } = build([insert('Show 第二季')])

    await strategy.findSeason(input(), providerConfig)

    expect(search).toHaveBeenCalledWith({ keyword: 'Show' })
    expect(search).toHaveBeenCalledTimes(1)
  })

  it('maps and resolves the only result on the wanted season', async () => {
    const { strategy, add } = build([
      insert('Show'),
      insert('Show 第二季'),
      insert('Show 3rd Season'),
    ])

    const result = await strategy.findSeason(input(), providerConfig)

    expect(add).toHaveBeenCalledTimes(1)
    expect(add.mock.calls[0][0]).toMatchObject({ key: 'Show S2' })
    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show 第二季' },
    })
  })

  it('reads the season from an alternative title', async () => {
    const { strategy } = build([
      insert('Show'),
      insert('進撃の巨人', { alternativeTitles: ['进击的巨人 第二季'] }),
    ])

    const result = await strategy.findSeason(input(), providerConfig)

    expect(result).toMatchObject({
      status: 'found',
      season: { title: '進撃の巨人' },
    })
  })

  it('disambiguates with the wanted season first when several match', async () => {
    const { strategy, add } = build([
      insert('Show'),
      insert('Show Season 2'),
      insert('Show 3rd Season'),
      insert('Show 第二季'),
    ])

    const result = await strategy.findSeason(input(), providerConfig)

    expect(titles(result)).toEqual([
      'Show Season 2',
      'Show 第二季',
      'Show',
      'Show 3rd Season',
    ])
    expect(add).not.toHaveBeenCalled()
  })

  it('disambiguates when no result is on the wanted season, even a single one', async () => {
    const { strategy, add } = build([insert('Show')])

    const result = await strategy.findSeason(
      input({ seasonDecorator: '第四季' }),
      providerConfig
    )

    expect(titles(result)).toEqual(['Show'])
    expect(add).not.toHaveBeenCalled()
  })

  it('counts a result without a season marker as season 1', async () => {
    const { strategy } = build([insert('Show 第二季'), insert('Show')])

    const result = await strategy.findSeason(
      input({ seasonDecorator: 'S1' }),
      providerConfig
    )

    expect(result).toMatchObject({ status: 'found', season: { title: 'Show' } })
  })

  it('auto-maps a single result when the page has no season', async () => {
    const { strategy } = build([insert('Show 第二季')])

    const result = await strategy.findSeason(
      input({ seasonDecorator: undefined, mapKey: 'Show' }),
      providerConfig
    )

    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show 第二季' },
    })
  })

  it('disambiguates several results when the page has no season', async () => {
    const { strategy } = build([insert('Show'), insert('Show 第二季')])

    const result = await strategy.findSeason(
      input({ seasonDecorator: undefined, mapKey: 'Show' }),
      providerConfig
    )

    expect(titles(result)).toEqual(['Show', 'Show 第二季'])
  })

  it('picks the TV entry over movies and OVAs on the same season', async () => {
    const { strategy } = build([
      insert('Show The Movie', { type: 'movie' }),
      insert('Show', { type: 'tvseries' }),
      insert('Show OVA', { type: 'ova' }),
      insert('Show 第二季', { type: 'tvseries' }),
    ])

    const result = await strategy.findSeason(
      input({ seasonDecorator: 'S1' }),
      providerConfig
    )

    expect(result).toMatchObject({ status: 'found', season: { title: 'Show' } })
  })

  it('rules out a result with fewer episodes than the page episode', async () => {
    const { strategy } = build([
      insert('Show Season 2', { episodeCount: 12 }),
      insert('Show 第二季', { episodeCount: 24 }),
    ])

    const result = await strategy.findSeason(
      input({ episodeNumber: 13 }),
      providerConfig
    )

    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show 第二季' },
    })
  })

  it('lists the narrowed results first when several remain', async () => {
    const { strategy } = build([
      insert('Show Season 2', { type: 'movie' }),
      insert('Show', { type: 'tvseries' }),
      insert('Show 第二季', { type: 'tvseries' }),
      insert('Show S2', { type: 'tvseries' }),
    ])

    const result = await strategy.findSeason(input(), providerConfig)

    expect(titles(result)).toEqual([
      'Show 第二季',
      'Show S2',
      'Show Season 2',
      'Show',
    ])
  })

  it('searches again with the season in the keyword when nothing is on the season', async () => {
    const { strategy, search, add } = build(
      [insert('Show'), insert('Show: Arc Name')],
      [insert('Show: Arc Name')]
    )

    const result = await strategy.findSeason(input(), providerConfig)

    expect(search).toHaveBeenLastCalledWith({ keyword: 'Show S2' })
    expect(add.mock.calls[0][0]).toMatchObject({ key: 'Show S2' })
    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show: Arc Name' },
    })
  })

  it('disambiguates with the first results when the season keyword is still ambiguous', async () => {
    const { strategy, add } = build(
      [insert('Show'), insert('Show: Arc Name')],
      [insert('Show: Arc Name'), insert('Show: Other Arc')]
    )

    const result = await strategy.findSeason(input(), providerConfig)

    expect(titles(result)).toEqual(['Show', 'Show: Arc Name'])
    expect(add).not.toHaveBeenCalled()
  })

  it('narrows the season keyword results by episode count', async () => {
    const { strategy } = build(
      [insert('Show')],
      [
        insert('Show: Arc Name', { episodeCount: 12 }),
        insert('Show: Arc Name Part 2', { episodeCount: 24 }),
      ]
    )

    const result = await strategy.findSeason(
      input({ episodeNumber: 13 }),
      providerConfig
    )

    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show: Arc Name Part 2' },
    })
  })

  it('ignores a season keyword result that names another season', async () => {
    const { strategy, add } = build([insert('Show')], [insert('Show 第二季')])

    const result = await strategy.findSeason(
      input({ seasonDecorator: 'S3', mapKey: 'Show S3' }),
      providerConfig
    )

    expect(titles(result)).toEqual(['Show'])
    expect(add).not.toHaveBeenCalled()
  })

  it('disambiguates with the first results when the season keyword search fails', async () => {
    const { strategy, add } = build(
      [insert('Show'), insert('Show: Arc Name')],
      new Error('429 Too Many Requests')
    )

    const result = await strategy.findSeason(input(), providerConfig)

    expect(titles(result)).toEqual(['Show', 'Show: Arc Name'])
    expect(add).not.toHaveBeenCalled()
  })

  it('reports none when the search returns nothing', async () => {
    const { strategy } = build([])

    const result = await strategy.findSeason(input(), providerConfig)

    expect(result).toEqual({ status: 'none' })
  })
})

describe('SearchMatchingStrategy as a fallback', () => {
  it('takes the same show and season without saving a mapping', async () => {
    const { strategy, add } = build([insert('Show'), insert('Show 第二季')])

    const result = await strategy.findFallbackSeason(
      input(),
      providerConfig,
      undefined
    )

    expect(result).toMatchObject({
      status: 'found',
      season: { title: 'Show 第二季' },
    })
    expect(add).not.toHaveBeenCalled()
  })

  it('rejects a lone result for another show', async () => {
    const { strategy } = build([insert('Show: The Other One')])

    const result = await strategy.findFallbackSeason(
      input(),
      providerConfig,
      undefined
    )

    expect(result).toEqual({ status: 'none' })
  })

  it('leaves two equally good results for the user', async () => {
    const { strategy } = build([
      insert('Show S2', { indexedId: 'a' }),
      insert('Show 第二季', { indexedId: 'b' }),
    ])

    const result = await strategy.findFallbackSeason(
      input(),
      providerConfig,
      undefined
    )

    expect(titles(result)).toEqual(['Show S2', 'Show 第二季'])
  })
})
