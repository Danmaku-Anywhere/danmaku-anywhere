import type {
  CustomEpisode,
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import type { MatchingStrategyType } from './MatchingStrategyType'

export interface SeasonSearchRequest {
  keyword: string
  episode?: string
  providerConfigId: string
}

export interface SeasonGetAllRequest {
  includeEmpty?: boolean
}

export type SeasonQueryFilter = {
  id?: number
  ids?: number[]
  manifestId?: string
  providerConfigId?: string
  indexedId?: string
}

export interface MatchEpisodeInput {
  mapKey: string
  title: string
  episodeNumber?: number
  // if available, use seasonId to disambiguate
  seasonId?: number
  // the season as written on the page ("S2", "第二季", "2"), used to pick
  // among search results
  seasonDecorator?: string
  originalTitle?: string
}

export type SourceAttemptReason =
  | 'noMatch'
  | 'noEpisode'
  | 'noComments'
  | 'busy'
  | 'refused'
  | 'unreachable'
  | 'failed'

/** Why a source gave no comments for the episode being matched. */
export interface SourceAttempt {
  providerConfigId: string
  reason: SourceAttemptReason
  // When a busy source may be asked again, in epoch milliseconds.
  retryAt?: number
}

export interface MatchEpisodeMetadata {
  providerConfig?: ProviderConfig
  strategy: MatchingStrategyType
  // The sources tried before this one, in order.
  attempts?: SourceAttempt[]
}

export type MatchEpisodeResult =
  | {
      status: 'success'
      data: WithSeason<EpisodeMeta> | CustomEpisode
      metadata: MatchEpisodeMetadata
    }
  | {
      status: 'disambiguation'
      data: Season[]
      metadata: MatchEpisodeMetadata
    }
  | {
      status: 'notFound'
      data: null
      cause: string
      attempts?: SourceAttempt[]
    }
