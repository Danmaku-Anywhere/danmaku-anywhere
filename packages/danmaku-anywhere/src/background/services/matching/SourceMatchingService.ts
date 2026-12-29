import type {
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import type {
  MatchEpisodeInput,
  MatchEpisodeResult,
  SourceAttempt,
  SourceAttemptReason,
} from '@/common/anime/dto'
import type { MatchingStrategyType } from '@/common/anime/MatchingStrategyType'
import { namedSeasonOf, splitSeason } from '@/common/anime/seasonRank'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import {
  getSourceError,
  isUnreachableError,
} from '@/common/providers/SourceError'
import { ProviderService } from '../providers/ProviderService'
import { SourceCapabilityService } from '../providers/SourceCapabilityService'
import { SourceCooldownService } from '../providers/SourceCooldownService'
import { EpisodeResolutionService } from './EpisodeResolutionService'
import { knownDdpEpisodeId, usesDdpEpisodeIds } from './knownDdpEpisode'
import { MappingMatchingStrategy } from './strategies/MappingMatchingStrategy'
import {
  SearchMatchingStrategy,
  type SeasonSearch,
} from './strategies/SearchMatchingStrategy'

// Each source costs a few requests, so one play stops well short of asking
// everything a user may have installed.
export const MAX_SOURCES_ASKED = 4

type NumberedInput = MatchEpisodeInput & { episodeNumber: number }

interface Step {
  config: ProviderConfig
  strategy: MatchingStrategyType
  // Set when the user or a saved mapping already chose the season.
  season?: Season
  // The source at the top of the user's list, tried for an unmapped title.
  first: boolean
}

/**
 * What to look for in the sources nobody chose a season in. A season chosen in
 * another source says which show this is better than the page does: a page
 * titled "Show" can be mapped to its second season.
 */
function wantedShow(input: NumberedInput, chosen?: Season): NumberedInput {
  if (!chosen) {
    return input
  }
  const season = namedSeasonOf(chosen)
  return {
    ...input,
    title: splitSeason(chosen.title).name,
    seasonDecorator: season === null ? undefined : `S${season}`,
  }
}

function attemptFromError(
  providerConfigId: string,
  error: unknown
): SourceAttempt {
  const sourceError = getSourceError(error)
  if (sourceError?.problem === 'sourceBusy') {
    return { providerConfigId, reason: 'busy', retryAt: sourceError.retryAt }
  }
  if (sourceError?.problem === 'requestRefused') {
    return { providerConfigId, reason: 'refused' }
  }
  if (sourceError?.problem === 'noComments') {
    return { providerConfigId, reason: 'noComments' }
  }
  if (isUnreachableError(error)) {
    return { providerConfigId, reason: 'unreachable' }
  }
  return { providerConfigId, reason: 'failed' }
}

/**
 * Looks for an episode's comments in the enabled sources, one after another in
 * the order of the user's list, and stops at the first that has some. Seasons
 * already chosen for the title come before any search.
 */
@injectable('Singleton')
export class SourceMatchingService {
  private readonly logger: ILogger

  constructor(
    @inject(MappingMatchingStrategy)
    private mappingStrategy: MappingMatchingStrategy,
    @inject(SearchMatchingStrategy)
    private searchStrategy: SearchMatchingStrategy,
    @inject(EpisodeResolutionService)
    private episodeResolver: EpisodeResolutionService,
    @inject(SourceCapabilityService)
    private sourceCapabilities: SourceCapabilityService,
    @inject(SourceCooldownService)
    private cooldowns: SourceCooldownService,
    @inject(ProviderService) private providerService: ProviderService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[SourceMatchingService]')
  }

  async match(
    input: NumberedInput,
    signal: AbortSignal
  ): Promise<MatchEpisodeResult> {
    const attempts: SourceAttempt[] = []
    let asked = 0
    let year: number | undefined
    // Found in DanDanPlay, which then had no comments to give.
    let ddpEpisode: WithSeason<EpisodeMeta> | undefined
    let offer: { seasons: Season[]; step: Step } | undefined

    const steps = await this.plan(input)
    const wanted = wantedShow(input, steps[0]?.season)

    for (const step of steps) {
      if (signal.aborted) {
        break
      }
      const { config, strategy } = step
      const metadata = { strategy, providerConfig: config, attempts }
      const miss = (reason: SourceAttemptReason) => {
        attempts.push({ providerConfigId: config.id, reason })
      }

      const known =
        step.season ??
        (await this.searchStrategy.findKnownSeason(wanted, config, year))
      const stored = known
        ? await this.episodeResolver.findStored(known, input.episodeNumber)
        : null
      if (stored) {
        return { status: 'success', data: stored, metadata }
      }
      year ??= known?.year

      const retryAt = await this.cooldowns.activeUntil(config)
      if (retryAt !== undefined) {
        attempts.push({ providerConfigId: config.id, reason: 'busy', retryAt })
        continue
      }
      if (asked === MAX_SOURCES_ASKED) {
        continue
      }
      asked += 1

      this.logger.debug(`Trying ${config.name}`)
      let episode: WithSeason<EpisodeMeta> | null = null
      try {
        const found = await this.findSeason(step, wanted, year)
        if (found.status === 'ambiguous') {
          if (step.first) {
            return { status: 'disambiguation', data: found.seasons, metadata }
          }
          offer ??= { seasons: found.seasons, step }
        }
        if (found.status !== 'found') {
          miss('noMatch')
          continue
        }

        const { season } = found
        year ??= season.year
        episode = await this.episodeResolver.findInSource(
          season,
          input.episodeNumber,
          config
        )
        if (!episode) {
          miss('noEpisode')
          continue
        }
        if (signal.aborted) {
          break
        }

        // Saves the comments, so the page's own fetch reads them from storage.
        await this.providerService.getDanmaku(
          {
            type: 'by-meta',
            meta: episode,
            options: { automatic: true },
          },
          {
            signal,
            ddpEpisodeId: knownDdpEpisodeId(ddpEpisode, season),
          }
        )
        return { status: 'success', data: episode, metadata }
      } catch (error) {
        if (signal.aborted) {
          break
        }
        this.logger.warn(`${config.name} gave no comments:`, error)
        const attempt = attemptFromError(config.id, error)
        attempts.push(attempt)
        const hasNoComments =
          attempt.reason === 'noComments' || attempt.reason === 'refused'
        if (episode && hasNoComments && usesDdpEpisodeIds(config)) {
          ddpEpisode = episode
        }
      }
    }

    if (signal.aborted) {
      return { status: 'notFound', data: null, cause: 'Superseded' }
    }
    if (offer) {
      const { strategy, config } = offer.step
      return {
        status: 'disambiguation',
        data: offer.seasons,
        metadata: { strategy, providerConfig: config, attempts },
      }
    }
    return {
      status: 'notFound',
      data: null,
      cause: 'No source has comments for this episode',
      attempts,
    }
  }

  private async plan(input: NumberedInput): Promise<Step[]> {
    const mapped = await this.mappingStrategy.findSeasons(input)
    const chosen = new Set(mapped.map(({ config }) => config.id))
    const searchable = (
      await this.sourceCapabilities.getSearchMatchProviders()
    ).filter((config) => !chosen.has(config.id))
    return [
      ...mapped.map(({ season, config }): Step => ({
        config,
        season,
        strategy: 'mapping',
        first: false,
      })),
      ...searchable.map((config, index): Step => ({
        config,
        strategy: 'search',
        first: mapped.length === 0 && index === 0,
      })),
    ]
  }

  private async findSeason(
    { season, first, config }: Step,
    input: NumberedInput,
    year: number | undefined
  ): Promise<SeasonSearch> {
    if (season) {
      return { status: 'found', season }
    }
    if (first) {
      return this.searchStrategy.findSeason(input, config)
    }
    return this.searchStrategy.findFallbackSeason(input, config, year)
  }
}
