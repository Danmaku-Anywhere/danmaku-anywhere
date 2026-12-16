import type {
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import type {
  MatchEpisodeMetadata,
  MatchEpisodeResult,
} from '@/common/anime/dto'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { resolveSeasonConfig } from '@/common/providers/resolveSeasonConfig'
import { serializeError } from '@/common/utils/serializeError'
import { SourceCapabilityService } from '../providers/SourceCapabilityService'

@injectable('Singleton')
export class EpisodeResolutionService {
  constructor(
    @inject(ProviderConfigService)
    private providerConfigService: ProviderConfigService,
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService
  ) {}

  private async episodesProvider(season: Season) {
    const providerConfig = resolveSeasonConfig(
      season,
      await this.providerConfigService.getAll()
    )
    if (!providerConfig) {
      throw new Error(`Provider config not found for season: ${season.title}`)
    }
    return this.sourceCapabilities.sourceProvider(providerConfig, 'episodes')
  }

  async resolveEpisode(
    season: Season,
    episodeNumber: number
  ): Promise<WithSeason<EpisodeMeta>> {
    const service = await this.episodesProvider(season)
    const match = await service.findEpisode(season, episodeNumber)
    if (match) {
      return match
    }
    throw new Error(
      `Episode ${episodeNumber} not found in season: ${season.title}`
    )
  }

  private async onlyEpisode(season: Season): Promise<WithSeason<EpisodeMeta>> {
    const service = await this.episodesProvider(season)
    const episodes = await service.getEpisodes(season.providerIds)
    if (episodes.length !== 1) {
      throw new Error(
        `The page names no episode and ${season.title} has ${episodes.length}`
      )
    }
    return { ...episodes[0], seasonId: season.id, season }
  }

  /**
   * Resolves the page's episode in a season. With no episode number on the
   * page, only a season with exactly one episode resolves.
   */
  async match(
    season: Season,
    episodeNumber: number | undefined,
    metadata: MatchEpisodeMetadata
  ): Promise<MatchEpisodeResult> {
    try {
      const data =
        episodeNumber === undefined
          ? await this.onlyEpisode(season)
          : await this.resolveEpisode(season, episodeNumber)
      return { status: 'success', data, metadata }
    } catch (e) {
      return {
        status: 'notFound',
        data: null,
        cause: serializeError(e).message,
      }
    }
  }
}
