import { useNavigate } from 'react-router'
import { z } from 'zod'
import { useUpsertSeason } from '@/common/anime/queries/useUpsertSeason'
import { SearchPageCore } from '@/common/components/SearchPageCore/SearchPageCore'
import { usePopupScrollPosition } from '@/popup/pageState/usePopupScrollPosition'
import { usePopupState } from '@/popup/pageState/usePopupState'

const keywordSchema = z.string()
const providerIdSchema = z.string().optional()

export const SearchPage = () => {
  const navigate = useNavigate()

  const [keyword, setKeyword] = usePopupState(
    'search.keyword',
    keywordSchema,
    ''
  )
  const [providerId, setProviderId] = usePopupState(
    'search.providerId',
    providerIdSchema,
    undefined
  )
  const upsertSeason = useUpsertSeason()

  const resultsRef = usePopupScrollPosition<HTMLDivElement>('searchPage')

  return (
    <SearchPageCore
      resultsRef={resultsRef}
      searchTerm={keyword}
      onSearchTermChange={setKeyword}
      providerId={providerId}
      onProviderIdChange={setProviderId}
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
