import type {
  EpisodeMeta,
  Season,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { Suspense, useState } from 'react'
import { ErrorBoundary } from 'react-error-boundary'
import { BookmarkToggleButton } from '@/common/bookmark/components/BookmarkToggleButton'
import { BaseEpisodeListItem } from '@/common/components/EpisodeList/BaseEpisodeListItem'
import { EpisodeFilterHeader } from '@/common/components/EpisodeList/EpisodeFilterHeader'
import { EpisodeSearchList } from '@/common/components/EpisodeList/EpisodeSearchList'
import type { RenderEpisodeData } from '@/common/components/EpisodeList/types'
import { ErrorMessage } from '@/common/components/ErrorMessage'
import { ScrollBox } from '@/common/components/layout/ScrollBox'
import { TabLayout } from '@/common/components/layout/TabLayout'
import { TabToolbar } from '@/common/components/layout/TabToolbar'
import { useSeasonHasNoEpisodes } from '@/common/danmaku/queries/useSearchEpisode'
import { describeSourceError } from '@/common/providers/describeSourceError'
import { useLoadDanmaku } from '@/content/controller/common/hooks/useLoadDanmaku'

function SourceEpisodeItem({ data }: { data: RenderEpisodeData }) {
  const { loadMutation, load } = useLoadDanmaku()

  const handleFetchDanmaku = async (meta: WithSeason<EpisodeMeta>) => {
    await load({
      type: 'by-meta',
      meta,
      options: { forceUpdate: true },
    })
  }

  return (
    <BaseEpisodeListItem
      episode={data.danmaku ?? data.episode}
      index={data.index}
      isLoading={loadMutation.isPending || data.isLoading}
      onClick={handleFetchDanmaku}
    />
  )
}

type SeasonDetailsPageProps = {
  season: Season
  onGoBack: () => void
}

export const SeasonDetailsPage = ({
  season,
  onGoBack,
}: SeasonDetailsPageProps) => {
  const [filter, setFilter] = useState('')
  const noEpisodes = useSeasonHasNoEpisodes(season.id)

  return (
    <TabLayout>
      <TabToolbar showBackButton onGoBack={onGoBack} title={season.title}>
        {noEpisodes ? null : <BookmarkToggleButton season={season} />}
      </TabToolbar>
      <EpisodeFilterHeader
        season={season}
        filter={filter}
        onFilterChange={setFilter}
        sx={{ px: 1.25, pt: 1, pb: 0.5, flexShrink: 0 }}
      />
      <ScrollBox
        sx={{ overflow: 'auto', flex: 1, minHeight: 0, px: 0.5, pb: 1 }}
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
