import type { EpisodeMeta, WithSeason } from '@danmaku-anywhere/danmaku-model'
import { Suspense, useState } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { Navigate, useSearchParams } from 'react-router'
import { useGetSeasonSuspense } from '@/common/anime/queries/useSeasons'
import { BookmarkToggleButton } from '@/common/bookmark/components/BookmarkToggleButton'
import { BaseEpisodeListItem } from '@/common/components/EpisodeList/BaseEpisodeListItem'
import { EpisodeFilterHeader } from '@/common/components/EpisodeList/EpisodeFilterHeader'
import { EpisodeSearchList } from '@/common/components/EpisodeList/EpisodeSearchList'
import type { RenderEpisodeData } from '@/common/components/EpisodeList/types'
import { ErrorMessage } from '@/common/components/ErrorMessage'
import { ScrollBox } from '@/common/components/layout/ScrollBox'
import { TabLayout } from '@/common/components/layout/TabLayout'
import { TabToolbar } from '@/common/components/layout/TabToolbar'
import { useFetchDanmakuWithToast } from '@/common/danmaku/queries/useFetchDanmaku'
import { useSeasonHasNoEpisodes } from '@/common/danmaku/queries/useSearchEpisode'
import { describeSourceError } from '@/common/providers/describeSourceError'
import { useGoBack } from '@/popup/hooks/useGoBack'

function SourceEpisodeItem({ data }: { data: RenderEpisodeData }) {
  const { mutate: load, isPending } = useFetchDanmakuWithToast()

  const handleFetchDanmaku = (meta: WithSeason<EpisodeMeta>) => {
    load({
      type: 'by-meta',
      meta,
      options: { forceUpdate: true },
    })
  }

  return (
    <BaseEpisodeListItem
      isLoading={isPending || data.isLoading}
      episode={data.danmaku ?? data.episode}
      index={data.index}
      onClick={(meta) => handleFetchDanmaku(meta)}
    />
  )
}

export const SeasonDetailsPage = () => {
  const [params] = useSearchParams()
  const seasonId = Number(params.get('id'))

  if (!Number.isInteger(seasonId) || seasonId <= 0) {
    return <Navigate to="/search" replace />
  }

  return <SeasonDetails seasonId={seasonId} />
}

function SeasonDetails({ seasonId }: { seasonId: number }) {
  const { data: seasons } = useGetSeasonSuspense({ id: seasonId })
  const season = seasons.at(0)
  const goBack = useGoBack()
  const [filter, setFilter] = useState('')
  const noEpisodes = useSeasonHasNoEpisodes(season?.id)

  if (!season) {
    return <Navigate to="/search" replace />
  }

  return (
    <TabLayout>
      <TabToolbar title={season.title} showBackButton onGoBack={goBack}>
        {noEpisodes ? null : <BookmarkToggleButton season={season} />}
      </TabToolbar>
      <EpisodeFilterHeader
        season={season}
        filter={filter}
        onFilterChange={setFilter}
        sx={{ px: 2, pb: 0.5, flexShrink: 0 }}
      />
      <ScrollBox
        sx={{ overflow: 'auto', flex: 1, minHeight: 0, px: 1.25, pb: 1.5 }}
      >
        <ErrorBoundary
          fallbackRender={({ error }) => (
            <ErrorMessage message={describeSourceError(error)} />
          )}
        >
          <Suspense fallback={null}>
            <EpisodeSearchList
              season={season}
              filter={filter}
              renderEpisode={(data) => <SourceEpisodeItem data={data} />}
            />
          </Suspense>
        </ErrorBoundary>
      </ScrollBox>
    </TabLayout>
  )
}
