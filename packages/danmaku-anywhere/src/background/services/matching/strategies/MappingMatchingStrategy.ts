import { inject, injectable } from 'inversify'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { resolveSeasonConfig } from '@/common/providers/resolveSeasonConfig'
import type { TitleMapping } from '@/common/titleMapping/TitleMapping'
import { SourceCapabilityService } from '../../providers/SourceCapabilityService'
import { EpisodeResolutionService } from '../EpisodeResolutionService'
import type { IMatchingStrategy } from './IMatchingStrategy'

@injectable()
export class MappingMatchingStrategy implements IMatchingStrategy {
  readonly name = 'mapping'
  private logger: ILogger

  constructor(
    @inject(SeasonService) private seasonService: SeasonService,
    @inject(ProviderConfigService)
    private providerConfigService: ProviderConfigService,
    @inject(EpisodeResolutionService)
    private episodeResolver: EpisodeResolutionService,
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[MappingMatchingStrategy]')
  }

  async match(
    input: MatchEpisodeInput,
    mapping: TitleMapping | undefined
  ): Promise<MatchEpisodeResult | null> {
    if (!mapping) {
      return null
    }
    const autoProviders = await this.sourceCapabilities.getMappingProviders()
    for (const providerConfig of autoProviders) {
      const mappedId = mapping.getSeasonId(providerConfig.id)
      if (mappedId === undefined) {
        continue
      }
      const season = await this.seasonService.getById(mappedId)
      if (season) {
        this.logger.debug('Found mapped season', mappedId)
        return this.episodeResolver.match(season, input.episodeNumber, {
          strategy: 'mapping',
          providerConfig,
        })
      }
    }
    return null
  }

  async matchPicked(seasonId: number, input: MatchEpisodeInput) {
    const season = await this.seasonService.getById(seasonId)
    if (!season) {
      return {
        status: 'notFound',
        data: null,
        cause: 'The picked season no longer exists',
      } satisfies MatchEpisodeResult
    }
    const providerConfig = resolveSeasonConfig(
      season,
      await this.providerConfigService.getAll()
    )
    return this.episodeResolver.match(season, input.episodeNumber, {
      strategy: 'mapping',
      providerConfig,
      proposal: {
        providerConfigId: season.providerConfigId,
        seasonId: season.id,
        via: 'picked',
      },
    })
  }
}
