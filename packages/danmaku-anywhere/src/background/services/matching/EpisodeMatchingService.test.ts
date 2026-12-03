import { describe, expect, it } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import type { MatchEpisodeInput } from '@/common/anime/dto'
import { LoggerSymbol } from '@/common/Logger'
import { createTestContainer } from '@/tests/createTestContainer'
import { silentLogger } from '@/tests/silentLogger'
import { EpisodeMatchingService } from './EpisodeMatchingService'
import { LocalMatchingStrategy } from './strategies/LocalMatchingStrategy'
import { MappingMatchingStrategy } from './strategies/MappingMatchingStrategy'
import { SearchMatchingStrategy } from './strategies/SearchMatchingStrategy'

function build() {
  const seen: MatchEpisodeInput[] = []
  const passing = {
    name: 'local',
    match: async (input: MatchEpisodeInput) => {
      seen.push(input)
      return null
    },
  }
  const service = createTestContainer(
    [backgroundContainerModule],
    [
      { identifier: LocalMatchingStrategy, value: passing },
      { identifier: MappingMatchingStrategy, value: passing },
      { identifier: SearchMatchingStrategy, value: passing },
      { identifier: LoggerSymbol, value: silentLogger },
    ]
  ).get(EpisodeMatchingService)
  return { service, seen }
}

describe('EpisodeMatchingService', () => {
  it.each([Number.NaN, Number.POSITIVE_INFINITY])(
    'passes an episode number of %s to the strategies as unknown',
    async (episodeNumber) => {
      const { service, seen } = build()

      await service.findMatchingEpisodes({
        mapKey: 'Show',
        title: 'Show',
        episodeNumber,
      })

      expect(seen.map((input) => input.episodeNumber)).toEqual([
        undefined,
        undefined,
        undefined,
      ])
    }
  )

  it('keeps a finite episode number', async () => {
    const { service, seen } = build()

    await service.findMatchingEpisodes({
      mapKey: 'Show',
      title: 'Show',
      episodeNumber: 2,
    })

    expect(seen[0].episodeNumber).toBe(2)
  })
})
