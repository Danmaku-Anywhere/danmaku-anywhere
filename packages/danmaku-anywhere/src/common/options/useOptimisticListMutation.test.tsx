import {
  QueryClient,
  QueryClientProvider,
  type UseMutationResult,
} from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { moveItem } from '@/common/utils/moveItem'
import { useOptimisticListMutation } from './useOptimisticListMutation'

const queryKey = ['configs']

type Move = { sourceIndex: number; destinationIndex: number }

const roots: Root[] = []

function renderReorder(
  queryClient: QueryClient,
  mutationFn: (move: Move) => Promise<unknown>
) {
  const result = {} as {
    current: UseMutationResult<unknown, Error, Move, unknown>
  }
  function Probe() {
    result.current = useOptimisticListMutation({
      queryKey,
      mutationFn,
      applyLocally: (items: string[], move: Move) =>
        moveItem(items, move.sourceIndex, move.destinationIndex),
    })
    return null
  }
  const root = createRoot(document.createElement('div'))
  roots.push(root)
  act(() => {
    root.render(
      <QueryClientProvider client={queryClient}>
        <Probe />
      </QueryClientProvider>
    )
  })
  return result
}

function cachedItems(queryClient: QueryClient) {
  return queryClient.getQueryData<{ data: string[] }>(queryKey)?.data
}

describe('useOptimisticListMutation', () => {
  let queryClient: QueryClient

  beforeEach(() => {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    queryClient = new QueryClient()
    queryClient.setQueryData(queryKey, { version: 2, data: ['a', 'b', 'c'] })
  })

  afterEach(() => {
    for (const root of roots.splice(0)) {
      act(() => {
        root.unmount()
      })
    }
    queryClient.clear()
  })

  it('shows the new order while the write is still pending', async () => {
    const write = Promise.withResolvers<void>()
    const reorder = renderReorder(queryClient, () => write.promise)

    let settled: Promise<unknown> = Promise.resolve()
    await act(async () => {
      settled = reorder.current.mutateAsync({
        sourceIndex: 0,
        destinationIndex: 2,
      })
    })

    expect(queryClient.getQueryData(queryKey)).toEqual({
      version: 2,
      data: ['b', 'c', 'a'],
    })

    await act(async () => {
      write.resolve()
      await settled
    })
  })

  it('puts the old order back when the write fails', async () => {
    const reorder = renderReorder(queryClient, async () => {
      throw new Error('QUOTA_BYTES quota exceeded')
    })

    await act(async () => {
      await reorder.current
        .mutateAsync({ sourceIndex: 0, destinationIndex: 2 })
        .catch(() => undefined)
    })

    expect(cachedItems(queryClient)).toEqual(['a', 'b', 'c'])
  })
})
