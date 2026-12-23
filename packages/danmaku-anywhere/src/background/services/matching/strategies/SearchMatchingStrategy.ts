import type { Season } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import {
  namedSeasonOf,
  narrowCandidates,
  rankBySeason,
} from '@/common/anime/seasonRank'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { SourceCapabilityService } from '../../providers/SourceCapabilityService'
import { EpisodeResolutionService } from '../EpisodeResolutionService'
import type { IMatchingStrategy } from './IMatchingStrategy'

@injectable()
export class SearchMatchingStrategy implements IMatchingStrategy {
  readonly name = 'search'

  private logger: ILogger

  constructor(
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService,
    @inject(SeasonService) private seasonService: SeasonService,
    @inject(EpisodeResolutionService)
    private episodeResolver: EpisodeResolutionService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('SearchStrategy')
  }

  async match(input: MatchEpisodeInput): Promise<MatchEpisodeResult | null> {
    const { title, episodeNumber } = input

    const autoProvider =
      await this.sourceCapabilities.getFirstSearchMatchProvider()

    if (!autoProvider) {
      return null
    }

    const service = await this.sourceCapabilities.searchProvider(autoProvider)

    const search = async (keyword: string) => {
      this.logger.debug('Searching for seasons')
      return this.seasonService.bulkUpsert(await service.search({ keyword }))
    }

    const foundSeasons = await search(title)

    if (foundSeasons.length === 0) {
      return { status: 'notFound', data: null, cause: 'No seasons found' }
    }

    const { chosen, ordered } = await this.pickBySeason(
      foundSeasons,
      input,
      search
    )

    if (chosen) {
      this.logger.debug('Single season found', chosen.id)
      return this.episodeResolver.match(chosen, episodeNumber, {
        strategy: 'search',
        providerConfig: autoProvider,
        proposal: {
          providerConfigId: chosen.providerConfigId,
          seasonId: chosen.id,
          via: 'auto-search',
        },
      })
    }

    return {
      status: 'disambiguation',
      data: ordered,
      metadata: { strategy: 'search', providerConfig: autoProvider },
    }
  }

  private async pickBySeason(
    foundSeasons: Season[],
    { title, identity, episodeNumber }: MatchEpisodeInput,
    search: (keyword: string) => Promise<Season[]>
  ): Promise<{ chosen: Season | undefined; ordered: Season[] }> {
    const wanted = identity.season?.kind === 'number' ? identity.season.n : null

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

    // With the season in the keyword ("Show S2"), the provider narrows the
    // results to that season itself.
    if (matches.length === 0) {
      try {
        const onSeason = (await search(`${title} S${wanted}`)).filter(
          (season) => {
            const named = namedSeasonOf(season)
            return named === null || named === wanted
          }
        )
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
