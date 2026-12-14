import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

interface OptimisticListMutation<TItem, TVariables> {
  queryKey: QueryKey
  mutationFn: (variables: TVariables) => Promise<unknown>
  applyLocally: (items: TItem[], variables: TVariables) => TItem[]
}

export function useOptimisticListMutation<TItem, TVariables>({
  queryKey,
  mutationFn,
  applyLocally,
}: OptimisticListMutation<TItem, TVariables>) {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn,
    onMutate: async (variables: TVariables) => {
      await queryClient.cancelQueries({ queryKey })
      const previousData = queryClient.getQueryData<{ data: TItem[] }>(queryKey)
      if (previousData) {
        queryClient.setQueryData(queryKey, {
          ...previousData,
          data: applyLocally(previousData.data, variables),
        })
      }
      return { previousData }
    },
    onError: (_, __, context) => {
      if (context?.previousData) {
        queryClient.setQueryData(queryKey, context.previousData)
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey })
    },
  })
}
