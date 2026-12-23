import type { Episode, GenericEpisode } from '@danmaku-anywhere/danmaku-model'
import { MutationObserver } from '@tanstack/react-query'
import { injectable } from 'inversify'
import type { DanmakuFetchDto, DanmakuFetchResult } from '@/common/danmaku/dto'
import { fetchDanmakuOptions } from '@/common/danmaku/queries/useFetchDanmaku'
import { isSourceEpisode } from '@/common/danmaku/utils'
import { queryClient } from '@/common/queries/queryClient'
import {
  type MountOptions,
  type MountResult,
  sendMount,
} from '@/content/controller/common/danmakuCommands'
import type { LoadOutcome } from '@/content/controller/common/outcomes'
import { useStore } from '@/content/controller/store/store'

export const LOAD_MUTATION_KEY = ['danmaku', 'load']

export interface LoadInput extends MountOptions {
  request: DanmakuFetchDto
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

/**
 * Fetches and mounts danmaku in the active frame. Fetches and mounts run as
 * mutations of the shared client, so the loading indicators that count
 * mutations cover them wherever they start.
 */
@injectable('Singleton')
export class DanmakuLoaderService {
  mountEpisodes(
    episodes: GenericEpisode[],
    options?: MountOptions
  ): Promise<MountResult> {
    return new MutationObserver(queryClient, {
      mutationFn: () => sendMount(episodes, options),
    }).mutate()
  }

  async mountEpisode(
    episode: GenericEpisode,
    options?: MountOptions
  ): Promise<LoadOutcome> {
    try {
      const result = await this.mountEpisodes([episode], options)
      if (result.status === 'cancelled') {
        return result
      }
    } catch (error) {
      return { status: 'mountFailed', error }
    }
    return { status: 'mounted', episode }
  }

  async fetchAndMount({
    request,
    signal,
    chosen,
  }: LoadInput): Promise<LoadOutcome> {
    let fetched: DanmakuFetchResult
    try {
      fetched = await this.fetchEpisode(request)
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
    return this.mountEpisode(episode, { signal, chosen })
  }

  /** Fetches and mounts one episode as a load the floating button shows. */
  loadEpisode(input: LoadInput): Promise<LoadOutcome> {
    return new MutationObserver(queryClient, {
      mutationKey: LOAD_MUTATION_KEY,
      mutationFn: (variables: LoadInput) => this.fetchAndMount(variables),
    }).mutate(input)
  }

  private fetchEpisode(request: DanmakuFetchDto): Promise<DanmakuFetchResult> {
    return new MutationObserver(queryClient, fetchDanmakuOptions).mutate(
      request
    )
  }
}
