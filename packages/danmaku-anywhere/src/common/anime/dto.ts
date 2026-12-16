import type {
  CustomEpisode,
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import type { MediaIdentity } from '@danmaku-anywhere/media-title'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import type { MappingSave, ProposedLink } from '@/common/titleMapping/commit'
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
  identity: MediaIdentity
  // The display title, which is also the first search keyword
  title: string
  originalTitle?: string
  episodeNumber?: number
  year?: number
  // A season the user picked. Matching uses it or reports a miss.
  seasonId?: number
}

export interface MatchEpisodeMetadata {
  providerConfig?: ProviderConfig
  strategy: MatchingStrategyType
  // The link a strategy found; the matching service turns it into `save`
  proposal?: ProposedLink
  save?: MappingSave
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
    }
