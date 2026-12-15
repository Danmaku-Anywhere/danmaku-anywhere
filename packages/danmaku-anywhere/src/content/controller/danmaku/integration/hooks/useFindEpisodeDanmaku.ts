import type { Season } from '@danmaku-anywhere/danmaku-model'
import { useEventCallback } from '@mui/material'
import { isCustomEpisode } from '@/common/danmaku/utils'
import type { useLoadDanmaku } from '@/content/controller/common/hooks/useLoadDanmaku'
import type { EpisodeOutcome } from '@/content/controller/common/outcomes'
import { commitMapping } from '@/content/controller/danmaku/integration/commitMapping'
import type { EpisodeRun } from '@/content/controller/danmaku/integration/episodeRuns'
import { matchEpisode } from '@/content/controller/danmaku/integration/matchEpisode'
import type { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { messageOf } from '@/content/controller/danmaku/integration/trace/messageOf'
import { recordLoadOutcome } from '@/content/controller/danmaku/integration/trace/recordLoadOutcome'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'

export type FindOutcome =
  | EpisodeOutcome
  | { status: 'ambiguous'; seasons: Season[] }

// An episode the page has moved on from comes back as 'cancelled' with
// nothing mounted.
type Loader = Pick<
  ReturnType<typeof useLoadDanmaku>,
  'loadMutation' | 'mountOutcome'
>

export function useFindEpisodeDanmaku({ loadMutation, mountOutcome }: Loader) {
  return useEventCallback(
    async (
      run: EpisodeRun,
      media: MediaInfo,
      season?: Season
    ): Promise<FindOutcome> => {
      const { beginAttempt, recordStage } = useMatchingTrace.getState()
      beginAttempt(run.id, season ? { season: season.title } : undefined)
      recordStage(run.id, 'match', { status: 'running', reason: 'matching' })

      const title = season?.title ?? media.title
      const matched = await matchEpisode({
        identity: media.identity,
        title: media.title,
        originalTitle: media.originalTitle,
        episodeNumber: media.episode,
        year: media.year,
        seasonId: season?.id,
      })
      if (!run.isCurrent()) {
        return { status: 'cancelled' }
      }

      switch (matched.status) {
        case 'failed':
          recordStage(run.id, 'match', {
            status: 'failed',
            reason: 'matchFailed',
            detail: { error: messageOf(matched.error) },
          })
          return { status: 'matchFailed', error: matched.error }
        case 'notFound':
          recordStage(run.id, 'match', { status: 'failed', reason: 'notFound' })
          return { status: 'notFound', title }
        case 'ambiguous':
          recordStage(run.id, 'match', {
            status: 'waiting',
            reason: 'needsSelection',
            detail: {
              strategy: matched.strategy,
              seasonCount: matched.seasons.length,
            },
          })
          return { status: 'ambiguous', seasons: matched.seasons }
        case 'matched':
          break
      }

      const { episode } = matched
      const local = isCustomEpisode(episode)
      recordStage(run.id, 'match', {
        status: 'ok',
        reason: 'resolved',
        detail: {
          strategy: matched.strategy,
          season: local ? undefined : episode.season.title,
          episode: episode.title,
        },
      })

      let outcome: EpisodeOutcome
      if (local) {
        recordStage(run.id, 'fetch', {
          status: 'skipped',
          reason: 'localEpisode',
        })
        recordStage(run.id, 'mount', { status: 'running', reason: 'mounting' })
        outcome = await mountOutcome(episode, run.signal)
      } else {
        recordStage(run.id, 'fetch', { status: 'running', reason: 'fetching' })
        outcome = await loadMutation.mutateAsync({
          request: {
            type: 'by-meta',
            meta: episode,
            options: {
              forceUpdate: false,
              automatic: true,
            },
          },
          signal: run.signal,
        })
      }
      recordLoadOutcome(run.id, outcome, local)
      const showing =
        outcome.status === 'mounted' || outcome.status === 'unchanged'
      const worthSaving = matched.proposal || matched.strategy === 'mapping'
      if (showing && worthSaving && run.isCurrent()) {
        await commitMapping(
          run.id,
          media,
          matched.proposal,
          matched.mappingVersion
        )
      }
      return outcome
    }
  )
}
