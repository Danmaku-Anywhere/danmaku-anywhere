import type { Season } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import {
  namedSeasonOf,
  narrowCandidates,
  parseSeasonNumber,
  rankBySeason,
} from '@/common/anime/seasonRank'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { SeasonMap } from '@/common/seasonMap/SeasonMap'
import { serializeError } from '@/common/utils/serializeError'
import { SourceCapabilityService } from '../../providers/SourceCapabilityService'
import {
  ChineseTitleService,
  isLatinTitle,
} from '../../titleLookup/ChineseTitleService'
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
    @inject(TitleMappingService)
    private titleMappingService: TitleMappingService,
    @inject(EpisodeResolutionService)
    private episodeResolver: EpisodeResolutionService,
    @inject(ChineseTitleService)
    private chineseTitleService: ChineseTitleService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('SearchStrategy')
  }

  async match(input: MatchEpisodeInput): Promise<MatchEpisodeResult | null> {
    const { title, mapKey, episodeNumber } = input

    const autoProvider =
      await this.sourceCapabilities.getFirstSearchMatchProvider()

    if (!autoProvider) {
      return null
    }

    const service = await this.sourceCapabilities.searchProvider(autoProvider)

    const search = async (keyword: string) => {
      this.logger.debug(`Searching for season: ${keyword}`)
      return this.seasonService.bulkUpsert(await service.search({ keyword }))
    }

    let foundSeasons = await search(title)
    let seasonKeyword = mapKey

    if (foundSeasons.length === 0 && isLatinTitle(title)) {
      const chineseTitle = await this.chineseTitleService.lookup(title)
      if (chineseTitle) {
        foundSeasons = await search(chineseTitle)
        seasonKeyword = chineseTitle + mapKey.slice(title.trim().length)
      }
    }

    if (foundSeasons.length === 0) {
      return { status: 'notFound', data: null, cause: 'No seasons found' }
    }

    const { chosen, ordered } = await this.pickBySeason(
      foundSeasons,
      input,
      () => search(seasonKeyword)
    )

    if (chosen) {
      this.logger.debug('Single season found, auto-mapping', chosen)

      await this.titleMappingService.add(SeasonMap.fromSeason(mapKey, chosen))

      if (episodeNumber === undefined) {
        return {
          status: 'notFound',
          data: null,
          cause: 'Episode number is undefined',
        }
      }

      try {
        const data = await this.episodeResolver.resolveEpisode(
          chosen,
          episodeNumber
        )
        return {
          status: 'success',
          data,
          metadata: { strategy: 'search', providerConfig: autoProvider },
        }
      } catch (e) {
        return {
          status: 'notFound',
          data: null,
          cause: serializeError(e).message,
        }
      }
    }

    return {
      status: 'disambiguation',
      data: ordered,
      metadata: { strategy: 'search', providerConfig: autoProvider },
    }
  }

  private async pickBySeason(
    foundSeasons: Season[],
    { episodeNumber, seasonDecorator }: MatchEpisodeInput,
    searchWithSeason: () => Promise<Season[]>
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
        const onSeason = (await searchWithSeason()).filter((season) => {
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
