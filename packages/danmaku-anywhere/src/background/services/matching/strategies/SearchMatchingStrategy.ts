import type { Season } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import { findConfidentMatch } from '@/common/anime/confidentMatch'
import type { MatchEpisodeInput } from '@/common/anime/dto'
import {
  namedSeasonOf,
  narrowCandidates,
  parseSeasonNumber,
  rankBySeason,
} from '@/common/anime/seasonRank'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { SeasonMap } from '@/common/seasonMap/SeasonMap'
import { SourceCapabilityService } from '../../providers/SourceCapabilityService'

export type SeasonSearch =
  | { status: 'found'; season: Season }
  | { status: 'ambiguous'; seasons: Season[] }
  | { status: 'none' }

@injectable()
export class SearchMatchingStrategy {
  private logger: ILogger

  constructor(
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService,
    @inject(SeasonService) private seasonService: SeasonService,
    @inject(TitleMappingService)
    private titleMappingService: TitleMappingService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('SearchStrategy')
  }

  /**
   * Searches the source the user put first. A single plausible result is
   * mapped to the title, and several are for the user to choose from.
   */
  async findSeason(
    input: MatchEpisodeInput,
    config: ProviderConfig
  ): Promise<SeasonSearch> {
    const search = (keyword: string) => this.search(config, keyword)
    const foundSeasons = await search(input.title)
    if (foundSeasons.length === 0) {
      return { status: 'none' }
    }

    const { chosen, ordered } = await this.pickBySeason(
      foundSeasons,
      input,
      search
    )
    if (!chosen) {
      return { status: 'ambiguous', seasons: ordered }
    }

    this.logger.debug('Single season found, auto-mapping', chosen)
    await this.titleMappingService.add(
      SeasonMap.fromSeason(input.mapKey, chosen)
    )
    return { status: 'found', season: chosen }
  }

  /**
   * Searches a source that is only tried because an earlier one had nothing.
   * Takes a result only when it is certainly the same show and season, and
   * saves no mapping: a mapping would put this source ahead of the user's
   * order from then on. `year` is the show's year according to an earlier
   * source.
   */
  async findFallbackSeason(
    input: MatchEpisodeInput,
    config: ProviderConfig,
    year: number | undefined
  ): Promise<SeasonSearch> {
    const found = await this.search(config, input.title)
    const { match, offer } = findConfidentMatch({ ...input, year }, found)
    if (match) {
      return { status: 'found', season: match }
    }
    if (offer.length > 0) {
      return { status: 'ambiguous', seasons: offer }
    }
    return { status: 'none' }
  }

  /** The season an earlier search of this source stored for the title. */
  async findKnownSeason(
    input: MatchEpisodeInput,
    config: ProviderConfig,
    year: number | undefined
  ): Promise<Season | undefined> {
    const known = await this.seasonService.filter({
      providerConfigId: config.id,
    })
    return findConfidentMatch({ ...input, year }, known).match
  }

  private async search(
    config: ProviderConfig,
    keyword: string
  ): Promise<Season[]> {
    this.logger.debug(`Searching ${config.name} for season: ${keyword}`)
    const service = await this.sourceCapabilities.searchProvider(config)
    return this.seasonService.bulkUpsert(await service.search({ keyword }))
  }

  private async pickBySeason(
    foundSeasons: Season[],
    { mapKey, episodeNumber, seasonDecorator }: MatchEpisodeInput,
    search: (keyword: string) => Promise<Season[]>
  ): Promise<{ chosen: Season | undefined; ordered: Season[] }> {
    const wanted =
      seasonDecorator === undefined ? null : parseSeasonNumber(seasonDecorator)

    if (wanted === null) {
      return {
        chosen: foundSeasons.length === 1 ? foundSeasons[0] : undefined,
        ordered: foundSeasons,
      }
    }

    const { matches } = rankBySeason(foundSeasons, wanted)
    const candidates = narrowCandidates(matches, episodeNumber)
    this.logger.debug(
      `Season ${wanted}: ${matches.length} results match, ${candidates.length} remain`
    )
    const ordered = [
      ...candidates,
      ...foundSeasons.filter((season) => !candidates.includes(season)),
    ]

    if (candidates.length === 1) {
      return { chosen: candidates[0], ordered }
    }

    // The map key is the title with the season appended ("Show S2"), which
    // the provider narrows to that season itself.
    if (matches.length === 0) {
      try {
        const onSeason = (await search(mapKey)).filter((season) => {
          const named = namedSeasonOf(season)
          return named === null || named === wanted
        })
        const retried = narrowCandidates(onSeason, episodeNumber)
        if (retried.length === 1) {
          return { chosen: retried[0], ordered }
        }
      } catch (e) {
        this.logger.warn('Search with the season keyword failed', e)
      }
    }

    return { chosen: undefined, ordered }
  }
}
