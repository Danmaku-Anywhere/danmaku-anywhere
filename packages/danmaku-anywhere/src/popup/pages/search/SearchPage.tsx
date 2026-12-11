import { useNavigate } from 'react-router'
import { useUpsertSeason } from '@/common/anime/queries/useUpsertSeason'
import { SearchPageCore } from '@/common/components/SearchPageCore/SearchPageCore'
import { useStoreScrollPosition } from '@/common/hooks/useStoreScrollPosition'
import { useStore } from '@/popup/store'

export const SearchPage = () => {
  const navigate = useNavigate()

  const search = useStore.use.search()
  const upsertSeason = useUpsertSeason()

  const resultsRef = useStoreScrollPosition<HTMLDivElement>('searchPage')

  return (
    <SearchPageCore
      resultsRef={resultsRef}
      searchTerm={search.keyword}
      onSearchTermChange={search.setKeyword}
      providerId={search.providerId}
      onProviderIdChange={search.setProviderId}
      onSeasonClick={(season) => {
        upsertSeason.mutate(season, {
          onSuccess: (persisted) => {
            navigate(`season?id=${persisted.id}`)
          },
        })
      }}
    />
  )
}
