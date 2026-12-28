import { useNavigate } from 'react-router'
import { z } from 'zod'
import { useUpsertSeason } from '@/common/anime/queries/useUpsertSeason'
import { SearchPageCore } from '@/common/components/SearchPageCore/SearchPageCore'
import { definePopupState } from '@/popup/pageState/definePopupState'
import { usePopupScrollPosition } from '@/popup/pageState/usePopupScrollPosition'

const useSearchState = definePopupState('search', {
  keyword: z.string().catch(''),
  providerId: z.string().optional().catch(undefined),
})

export const SearchPage = () => {
  const navigate = useNavigate()

  const [{ keyword, providerId }, setSearch] = useSearchState()
  const upsertSeason = useUpsertSeason()

  const resultsRef = usePopupScrollPosition<HTMLDivElement>('searchPage')

  return (
    <SearchPageCore
      resultsRef={resultsRef}
      searchTerm={keyword}
      onSearchTermChange={(value) => setSearch({ keyword: value })}
      providerId={providerId}
      onProviderIdChange={(id) => setSearch({ providerId: id })}
      onManageSources={() => navigate('/providers')}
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
