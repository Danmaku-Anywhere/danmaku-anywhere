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

  async resolveEpisode(
    season: Season,
    episodeNumber: number
  ): Promise<WithSeason<EpisodeMeta>> {
    const providerConfig = resolveSeasonConfig(
      season,
      await this.providerConfigService.getAll()
    )
    if (!providerConfig) {
      throw new Error(`Provider config not found for season: ${season.title}`)
    }
    const service = await this.sourceCapabilities.sourceProvider(
      providerConfig,
      'episodes'
    )

    const match = await service.findEpisode(season, episodeNumber)
    if (match) {
      return match
    }

    throw new Error(
      `Episode ${episodeNumber} not found in season: ${season.title}`
    )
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
    const number = episodeNumber ?? (season.episodeCount === 1 ? 1 : undefined)
    if (number === undefined) {
      return {
        status: 'notFound',
        data: null,
        cause: 'The page names no episode',
      }
    }
    try {
      const data = await this.resolveEpisode(season, number)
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
