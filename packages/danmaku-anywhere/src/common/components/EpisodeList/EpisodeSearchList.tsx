import type {
  EpisodeLite,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { Box, Skeleton, Stack, Typography } from '@mui/material'
import { useQuery } from '@tanstack/react-query'
import { Fragment, Suspense, useMemo } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { useTranslation } from 'react-i18next'
import type { RenderEpisode } from '@/common/components/EpisodeList/types'
import { ErrorMessage } from '@/common/components/ErrorMessage'
import { SuspenseImage } from '@/common/components/image/SuspenseImage'
import { useSearchEpisode } from '@/common/danmaku/queries/useSearchEpisode'
import { episodeQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import { IMAGE_ASSETS } from '@/images/ImageAssets'

interface NormalSeasonListItemProps {
  season: Season
  renderEpisode: RenderEpisode
  filter?: string
}

function EpisodeSkeleton() {
  return (
    <Box
      sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 1.25, py: 0.5 }}
    >
      <Skeleton variant="text" width={20} height={12} />
      <Skeleton variant="rounded" width={24} height={24} />
      <Skeleton variant="text" sx={{ flex: 1 }} height={14} />
    </Box>
  )
}

function FallbackEpisodeList() {
  return (
    <Stack spacing={0.25} sx={{ py: 0.5 }}>
      {Array.from({ length: 8 }, (_, i) => (
        <EpisodeSkeleton key={`skeleton-${i}`} />
      ))}
    </Stack>
  )
}

function NoEpisodes() {
  const { t } = useTranslation()

  return (
    <Stack
      spacing={0.5}
      sx={{
        height: 1,
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        px: 3,
        pb: 8,
      }}
    >
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <SuspenseImage src={IMAGE_ASSETS.Empty} width={120} height={120} />
        </Suspense>
      </ErrorBoundary>
      <Typography variant="subtitle2" data-testid="episode-list-empty">
        {t('searchPage.noEpisodes', 'No episodes')}
      </Typography>
      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
        {t(
          'searchPage.noEpisodesDetail',
          'This source has none for this title. The site may have taken it down.'
        )}
      </Typography>
    </Stack>
  )
}

function matchesFilter(title: string, filter?: string): boolean {
  if (!filter) {
    return true
  }
  return title.toLowerCase().includes(filter.toLowerCase())
}

function EpisodeListInner({
  season,
  renderEpisode,
  filter,
}: NormalSeasonListItemProps) {
  const { t } = useTranslation()
  const { data: episodes } = useSearchEpisode(season.id)

  const danmakuQuery = useQuery({
    queryKey: episodeQueryKeys.filterLite({ seasonId: season.id }),
    queryFn: async () => {
      const res = await chromeRpcClient.episodeFilterLite({
        seasonId: season.id,
      })
      return res.data
    },
    refetchOnMount: false,
    refetchOnWindowFocus: false,
    staleTime: Number.POSITIVE_INFINITY,
  })

  const danmakuByIndexedId = useMemo(() => {
    const map = new Map<string, WithSeason<EpisodeLite>>()
    for (const item of danmakuQuery.data ?? []) {
      map.set(item.indexedId, item)
    }
    return map
  }, [danmakuQuery.data])

  if (episodes.length === 0) {
    return <NoEpisodes />
  }

  if (!episodes.some((episode) => matchesFilter(episode.title, filter))) {
    return (
      <Typography
        variant="body2"
        data-testid="episode-list-empty"
        sx={{ color: 'text.secondary', textAlign: 'center', py: 3 }}
      >
        {t('searchPage.noMatchingEpisodes', 'No episodes match')}
      </Typography>
    )
  }

  return (
    <Stack spacing={0.25}>
      {episodes.map((episode, index) => {
        if (!matchesFilter(episode.title, filter)) {
          return null
        }
        return (
          <Fragment key={episode.indexedId}>
            {renderEpisode({
              episode,
              index,
              danmaku: danmakuByIndexedId.get(episode.indexedId) ?? null,
              isLoading: danmakuQuery.isLoading,
            })}
          </Fragment>
        )
      })}
    </Stack>
  )
}

export function EpisodeSearchList({
  season,
  renderEpisode,
  filter,
}: NormalSeasonListItemProps) {
  return (
    <ErrorBoundary
      fallbackRender={({ error }) => (
        <ErrorMessage message={(error as Error).message} />
      )}
    >
      <Suspense fallback={<FallbackEpisodeList />}>
        <EpisodeListInner
          season={season}
          renderEpisode={renderEpisode}
          filter={filter}
        />
      </Suspense>
    </ErrorBoundary>
  )
}
