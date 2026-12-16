import type { Episode, GenericEpisode } from '@danmaku-anywhere/danmaku-model'
import { MutationObserver } from '@tanstack/react-query'
import type { DanmakuFetchDto, DanmakuFetchResult } from '@/common/danmaku/dto'
import { fetchDanmakuOptions } from '@/common/danmaku/queries/useFetchDanmaku'
import { isSourceEpisode } from '@/common/danmaku/utils'
import { queryClient } from '@/common/queries/queryClient'
import {
  type MountResult,
  sendMount,
} from '@/content/controller/common/danmakuCommands'
import type { LoadOutcome } from '@/content/controller/common/outcomes'
import { useStore } from '@/content/controller/store/store'

export const LOAD_MUTATION_KEY = ['danmaku', 'load']

export interface LoadInput {
  request: DanmakuFetchDto
  signal?: AbortSignal
}

export function isOnlyMounted(episode: Episode): boolean {
  const { isMounted, episodes } = useStore.getState().danmaku
  if (!isMounted || episodes?.length !== 1) {
    return false
  }
  const [mounted] = episodes
  return isSourceEpisode(mounted) && mounted.id === episode.id
}

function providerConfigIdOf(request: DanmakuFetchDto) {
  return request.type === 'by-meta'
    ? request.meta.season.providerConfigId
    : undefined
}

// Fetches and mounts run as mutations of the shared client, so the loading
// indicators that count mutations cover them wherever they start.
function fetchEpisode(request: DanmakuFetchDto): Promise<DanmakuFetchResult> {
  return new MutationObserver(queryClient, fetchDanmakuOptions).mutate(request)
}

export function mountEpisodes(
  episodes: GenericEpisode[],
  signal?: AbortSignal
): Promise<MountResult> {
  return new MutationObserver(queryClient, {
    mutationFn: () => sendMount(episodes, signal),
  }).mutate()
}

export async function mountEpisode(
  episode: GenericEpisode,
  signal?: AbortSignal
): Promise<LoadOutcome> {
  try {
    const result = await mountEpisodes([episode], signal)
    if (result.status === 'cancelled') {
      return result
    }
  } catch (error) {
    return { status: 'mountFailed', error }
  }
  return { status: 'mounted', episode }
}

export async function fetchAndMount({
  request,
  signal,
}: LoadInput): Promise<LoadOutcome> {
  let fetched: DanmakuFetchResult
  try {
    fetched = await fetchEpisode(request)
  } catch (error) {
    if (signal?.aborted) {
      return { status: 'cancelled' }
    }
    return {
      status: 'fetchFailed',
      error,
      providerConfigId: providerConfigIdOf(request),
    }
  }
  const { episode, keptStored } = fetched
  if (signal?.aborted) {
    return { status: 'cancelled' }
  }
  if (keptStored && isOnlyMounted(episode)) {
    return { status: 'unchanged', keptStored }
  }
  return mountEpisode(episode, signal)
}

/** Fetches and mounts one episode as a load the floating button shows. */
export function loadEpisode(input: LoadInput): Promise<LoadOutcome> {
  return new MutationObserver(queryClient, {
    mutationKey: LOAD_MUTATION_KEY,
    mutationFn: fetchAndMount,
  }).mutate(input)
}
