import type {
  CommentEntity,
  EpisodeMeta,
  Season,
  SeasonInsert,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import type { DanmakuFetchByMeta } from '@/common/danmaku/dto'
import type { SourceStatus } from '@/common/providers/sourceCapabilities'

export type OmitSeasonId<T> = Omit<T, 'seasonId'>

export interface SeasonSearchParams {
  keyword: string
}

export interface ParseUrlResult {
  episodeMeta: OmitSeasonId<EpisodeMeta>
  seasonInsert: SeasonInsert
}

export interface DownloadedComments {
  comments: CommentEntity[]
  // False when part of the download failed and was skipped.
  complete: boolean
}

export interface SourceProvider {
  getStatus(): Promise<SourceStatus>

  search(params: SeasonSearchParams): Promise<SeasonInsert[]>

  getSeason(
    seasonRemoteIds: Season['providerIds']
  ): Promise<SeasonInsert | null>

  getEpisodes(
    seasonRemoteIds: Season['providerIds']
  ): Promise<OmitSeasonId<EpisodeMeta>[]>

  getDanmaku(
    request: DanmakuFetchByMeta,
    signal?: AbortSignal
  ): Promise<DownloadedComments>

  findEpisode(
    season: Season,
    episodeNumber: number
  ): Promise<WithSeason<EpisodeMeta> | null>

  canParse(url: string): Promise<boolean>

  parseUrl(url: string): Promise<ParseUrlResult | null>
}

export type IDanmakuProvider = SourceProvider
