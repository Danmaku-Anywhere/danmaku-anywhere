import type { Season } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { TitleMappingService } from '@/background/services/persistence/TitleMappingService'
import type { MatchEpisodeInput } from '@/common/anime/dto'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { resolveSeasonConfig } from '@/common/providers/resolveSeasonConfig'
import { SeasonMap } from '@/common/seasonMap/SeasonMap'
import { SourceCapabilityService } from '../../providers/SourceCapabilityService'

export interface MappedSeason {
  season: Season
  config: ProviderConfig
}

@injectable()
export class MappingMatchingStrategy {
  constructor(
    @inject(TitleMappingService)
    private titleMappingService: TitleMappingService,
    @inject(SeasonService) private seasonService: SeasonService,
    @inject(ProviderConfigService)
    private providerConfigService: ProviderConfigService,
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService
  ) {}

  /**
   * The seasons already chosen for this title, in the order to try them: the
   * one the user just picked, then the saved mapping of each enabled source.
   */
  async findSeasons({
    mapKey,
    seasonId,
  }: MatchEpisodeInput): Promise<MappedSeason[]> {
    const picked = seasonId ? await this.savePick(mapKey, seasonId) : undefined
    const mapping = await this.titleMappingService.get(mapKey)
    const seasons = picked ? [picked] : []
    for (const config of await this.sourceCapabilities.getMappingProviders()) {
      const mappedId = mapping?.getSeasonId(config.id)
      if (mappedId === undefined || config.id === picked?.config.id) {
        continue
      }
      const season = await this.seasonService.getById(mappedId)
      if (season) {
        seasons.push({ season, config })
      }
    }
    return seasons
  }

  private async savePick(
    mapKey: string,
    seasonId: number
  ): Promise<MappedSeason | undefined> {
    const season = await this.seasonService.getById(seasonId)
    if (!season) {
      return undefined
    }
    await this.titleMappingService.add(SeasonMap.fromSeason(mapKey, season))
    const config = resolveSeasonConfig(
      season,
      await this.providerConfigService.getAll()
    )
    return config ? { season, config } : undefined
  }
}
