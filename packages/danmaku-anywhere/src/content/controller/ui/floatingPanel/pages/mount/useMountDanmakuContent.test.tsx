import type { CustomEpisodeLite } from '@danmaku-anywhere/danmaku-model'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ChosenMountResult } from '@/content/controller/common/hooks/useLoadDanmaku'
import { useMountDanmakuContent } from './useMountDanmakuContent'

/**
 * Mounting danmaku picked in the popup or the floating panel finishes only
 * once the player has taken them, and reports what happened there. The
 * player side is held open by a stand-in for useLoadDanmaku, and the stored
 * episode comes from a stand-in background client.
 */

const player = vi.hoisted(() => ({
  settle: undefined as ((result: ChosenMountResult) => void) | undefined,
  mounted: [] as unknown[],
}))

vi.mock('@/content/controller/common/hooks/useLoadDanmaku', () => ({
  useLoadDanmaku: () => ({
    mountChosen: (episodes: unknown[]) => {
      player.mounted.push(...episodes)
      return new Promise<ChosenMountResult>((resolve) => {
        player.settle = resolve
      })
    },
  }),
}))

vi.mock('@/common/rpcClient/background/client', () => ({
  chromeRpcClient: {
    episodeFilterCustom: async ({ ids }: { ids: number[] }) => ({
      data: ids.map((id) => ({ ...lite, id, comments: [] })),
      context: {},
    }),
  },
}))

const lite: CustomEpisodeLite = {
  id: 7,
  title: 'Dense',
  commentCount: 3,
  schemaVersion: 4,
  timeUpdated: 0,
  version: 1,
}

let root: Root
let container: HTMLDivElement
let mutation: ReturnType<typeof useMountDanmakuContent>

function Probe() {
  mutation = useMountDanmakuContent()
  return null
}

beforeEach(async () => {
  player.settle = undefined
  player.mounted = []
  container = document.createElement('div')
  root = createRoot(container)
  const client = new QueryClient()
  await act(async () => {
    root.render(
      <QueryClientProvider client={client}>
        <Probe />
      </QueryClientProvider>
    )
  })
})

afterEach(() => {
  act(() => root.unmount())
})

async function startMount() {
  let outcome: ChosenMountResult | undefined
  const pending = mutation.mutateAsync([lite]).then((result) => {
    outcome = result
  })
  await vi.waitFor(() => {
    expect(player.settle).toBeDefined()
  })
  return { pending, outcome: () => outcome }
}

describe('useMountDanmakuContent', () => {
  it('finishes only after the player has mounted the danmaku', async () => {
    const { pending, outcome } = await startMount()

    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(outcome()).toBeUndefined()

    player.settle?.({ status: 'mounted' })
    await pending

    expect(outcome()).toEqual({ status: 'mounted' })
    expect(player.mounted).toEqual([expect.objectContaining({ id: 7 })])
  })

  it('reports a mount the player failed', async () => {
    const { pending, outcome } = await startMount()
    const error = new Error('No active frame to mount danmaku')

    player.settle?.({ status: 'failed', error })
    await pending

    expect(outcome()).toEqual({ status: 'failed', error })
  })
})
