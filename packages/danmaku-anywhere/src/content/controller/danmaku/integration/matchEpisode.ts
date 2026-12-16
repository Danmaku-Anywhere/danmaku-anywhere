import type { Season } from '@danmaku-anywhere/danmaku-model'
import type { MatchEpisodeInput, MatchEpisodeResult } from '@/common/anime/dto'
import type { MatchingStrategyType } from '@/common/anime/MatchingStrategyType'
import { Logger } from '@/common/Logger'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import type { MappingSave } from '@/common/titleMapping/commit'

type MatchedEpisode = Extract<MatchEpisodeResult, { status: 'success' }>['data']

export type EpisodeMatch =
  | {
      status: 'matched'
      episode: MatchedEpisode
      strategy: MatchingStrategyType
      save?: MappingSave
    }
  | { status: 'ambiguous'; seasons: Season[]; strategy: MatchingStrategyType }
  | { status: 'notFound' }
  | { status: 'failed'; error: unknown }

export async function matchEpisode(
  input: MatchEpisodeInput
): Promise<EpisodeMatch> {
  let result: MatchEpisodeResult
  try {
    result = (await chromeRpcClient.episodeMatch(input, { silent: true })).data
  } catch (error) {
    return { status: 'failed', error }
  }
  switch (result.status) {
    case 'success':
      return {
        status: 'matched',
        episode: result.data,
        strategy: result.metadata.strategy,
        save: result.metadata.save,
      }
    case 'disambiguation':
      return {
        status: 'ambiguous',
        seasons: result.data,
        strategy: result.metadata.strategy,
      }
    case 'notFound':
      Logger.info('No episode matched', result.cause)
      return { status: 'notFound' }
  }
}
