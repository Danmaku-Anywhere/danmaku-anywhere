import { useMutation, useSuspenseQuery } from '@tanstack/react-query'
import { titleMappingQueryKeys } from '@/common/queries/queryKeys'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import { TitleMapping } from '@/common/titleMapping/TitleMapping'

export function useTitleMappings() {
  return useSuspenseQuery({
    queryKey: titleMappingQueryKeys.all(),
    queryFn: async () => {
      const res = await chromeRpcClient.titleMappingGetAll()
      return TitleMapping.reviveAll(res.data)
    },
  })
}

export function useTitleMappingMutations() {
  const meta = { invalidates: [titleMappingQueryKeys.all()] }

  return {
    setProvider: useMutation({
      mutationFn: async (input: {
        id: string
        providerConfigId: string
        seasonId: number | null
      }) => {
        return chromeRpcClient.titleMappingSetProvider(input)
      },
      meta,
    }),
    setLocal: useMutation({
      mutationFn: async (input: { id: string; folderPath: string | null }) => {
        return chromeRpcClient.titleMappingSetLocal(input)
      },
      meta,
    }),
    delete: useMutation({
      mutationFn: async (id: string) => {
        return chromeRpcClient.titleMappingDelete({ id })
      },
      meta,
    }),
    deleteMany: useMutation({
      mutationFn: async (ids: string[]) => {
        return chromeRpcClient.titleMappingDeleteMany({ ids })
      },
      meta,
    }),
  }
}
