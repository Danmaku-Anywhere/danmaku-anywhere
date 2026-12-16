import { identityKey } from '@danmaku-anywhere/media-title'
import { inject, injectable } from 'inversify'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import type {
  MatchEpisodeInput,
  MatchEpisodeMetadata,
  MatchEpisodeResult,
} from '@/common/anime/dto'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { MappingSave } from '@/common/titleMapping/commit'
import type { TitleMapping } from '@/common/titleMapping/TitleMapping'
import type { IMatchingStrategy } from './strategies/IMatchingStrategy'
import { LocalMatchingStrategy } from './strategies/LocalMatchingStrategy'
import { MappingMatchingStrategy } from './strategies/MappingMatchingStrategy'
import { SearchMatchingStrategy } from './strategies/SearchMatchingStrategy'

// A row saved for one year of a title does not match a page showing another.
function usableMapping(mapping: TitleMapping | undefined, year?: number) {
  if (!mapping) {
    return undefined
  }
  if (
    mapping.year !== undefined &&
    year !== undefined &&
    mapping.year !== year
  ) {
    return undefined
  }
  return mapping
}

function saveFor(
  metadata: MatchEpisodeMetadata,
  mapping: TitleMapping | undefined,
  usable: TitleMapping | undefined,
  picked: boolean
): MappingSave | undefined {
  const expectedVersion = mapping ? mapping.updatedAt : null
  if (metadata.proposal) {
    // The row belongs to another year of this title, so what this page found
    // must not replace it, unless the user picked the season themselves.
    if (mapping !== undefined && usable === undefined && !picked) {
      return undefined
    }
    return { kind: 'link', link: metadata.proposal, expectedVersion }
  }
  if (metadata.strategy === 'mapping' && usable) {
    return { kind: 'sighting', expectedVersion: usable.updatedAt }
  }
  return undefined
}

@injectable('Singleton')
export class EpisodeMatchingService {
  private logger: ILogger
  private strategies: IMatchingStrategy[]

  constructor(
    @inject(LocalMatchingStrategy) localStrategy: LocalMatchingStrategy,
    @inject(MappingMatchingStrategy)
    private mappingStrategy: MappingMatchingStrategy,
    @inject(SearchMatchingStrategy) searchStrategy: SearchMatchingStrategy,
    @inject(TitleMappingService)
    private titleMappingService: TitleMappingService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.strategies = [localStrategy, mappingStrategy, searchStrategy]
    this.logger = logger.sub('[EpisodeMatchingService]')
  }

  async findMatchingEpisodes(
    input: MatchEpisodeInput
  ): Promise<MatchEpisodeResult> {
    const mapping = await this.titleMappingService.get(
      identityKey(input.identity)
    )
    const usable = usableMapping(mapping, input.year)
    const result = await this.match(input, usable)
    if (result.status !== 'success') {
      return result
    }
    const { proposal: _proposal, ...metadata } = result.metadata
    return {
      ...result,
      metadata: {
        ...metadata,
        save: saveFor(
          result.metadata,
          mapping,
          usable,
          input.seasonId !== undefined
        ),
      },
    }
  }

  private async match(
    input: MatchEpisodeInput,
    mapping: TitleMapping | undefined
  ): Promise<MatchEpisodeResult> {
    if (input.seasonId !== undefined) {
      return this.mappingStrategy.matchPicked(input.seasonId, input)
    }
    for (const strategy of this.strategies) {
      this.logger.debug(`Matching using strategy ${strategy.name}`)
      const result = await strategy.match(input, mapping)
      if (result) {
        this.logger.debug(
          `Strategy ${strategy.name} returned result`,
          result.status
        )
        return result
      }
    }

    return {
      status: 'notFound',
      data: null,
      cause: 'All strategies returned null',
    }
  }
}
