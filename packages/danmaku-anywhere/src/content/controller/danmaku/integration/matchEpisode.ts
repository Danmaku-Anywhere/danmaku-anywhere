import type { Season } from '@danmaku-anywhere/danmaku-model'
import type {
  MatchEpisodeInput,
  MatchEpisodeResult,
  SourceAttempt,
} from '@/common/anime/dto'
import { Logger } from '@/common/Logger'
import { chromeRpcClient } from '@/common/rpcClient/background/client'

type MatchedEpisode = Extract<MatchEpisodeResult, { status: 'success' }>['data']

export type EpisodeMatch =
  | { status: 'matched'; episode: MatchedEpisode; attempts: SourceAttempt[] }
  | { status: 'ambiguous'; seasons: Season[] }
  | { status: 'notFound'; attempts: SourceAttempt[] }
  | { status: 'failed'; error: unknown }

export async function matchEpisode(
  input: MatchEpisodeInput
): Promise<EpisodeMatch> {
  let result: MatchEpisodeResult
  try {
    result = (await chromeRpcClient.episodeMatch(input)).data
  } catch (error) {
    return { status: 'failed', error }
  }
  switch (result.status) {
    case 'success':
      return {
        status: 'matched',
        episode: result.data,
        attempts: result.metadata.attempts ?? [],
      }
    case 'disambiguation':
      return { status: 'ambiguous', seasons: result.data }
    case 'notFound':
      Logger.info(`No episode matched for ${input.title}`, result.cause)
      return { status: 'notFound', attempts: result.attempts ?? [] }
  }
}
