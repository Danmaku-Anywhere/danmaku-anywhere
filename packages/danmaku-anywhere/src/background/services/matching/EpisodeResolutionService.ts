import type {
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { findEpisodeByNumber } from '../providers/common/findEpisodeByNumber'
import { SourceCapabilityService } from '../providers/SourceCapabilityService'

@injectable('Singleton')
export class EpisodeResolutionService {
  constructor(
    @inject(DanmakuService) private danmakuService: DanmakuService,
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService
  ) {}

  /** The episode when its comments are already stored, without a request. */
  async findStored(
    season: Season,
    episodeNumber: number
  ): Promise<WithSeason<EpisodeMeta> | null> {
    const stored = await this.danmakuService.filterLite({ seasonId: season.id })
    return findEpisodeByNumber(
      stored.filter((episode) => episode.commentCount > 0),
      episodeNumber
    )
  }

  async findInSource(
    season: Season,
    episodeNumber: number,
    config: ProviderConfig
  ): Promise<WithSeason<EpisodeMeta> | null> {
    const service = await this.sourceCapabilities.sourceProvider(
      config,
      'episodes'
    )
    return service.findEpisode(season, episodeNumber)
  }
}
