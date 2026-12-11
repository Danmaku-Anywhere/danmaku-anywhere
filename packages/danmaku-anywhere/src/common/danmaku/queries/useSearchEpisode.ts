import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import { seasonQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'

function episodesQuery(seasonId: number) {
  return {
    queryKey: seasonQueryKeys.episodes(seasonId),
    queryFn: () => {
      return chromeRpcClient.episodeFetchBySeason({
        seasonId,
      })
    },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  }
}

export const useSearchEpisode = (seasonId: number) => {
  return useSuspenseQuery({
    ...episodesQuery(seasonId),
    select: (data) => data.data,
  })
}

export function useSeasonHasNoEpisodes(seasonId: number | undefined): boolean {
  const { data } = useQuery({
    ...episodesQuery(seasonId ?? 0),
    enabled: seasonId !== undefined,
    select: (res) => res.data.length === 0,
  })
  return data === true
}
