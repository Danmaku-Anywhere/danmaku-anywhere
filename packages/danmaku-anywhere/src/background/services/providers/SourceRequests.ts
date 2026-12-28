import {
  type FetchLike,
  HttpStatusError,
  NetworkError,
  type RunOptions,
} from '@danmaku-anywhere/dango'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { SourceError } from '@/common/providers/SourceError'
import type { SourceCooldownService } from './SourceCooldownService'

const TOO_MANY_REQUESTS = 429
// The browser stops a service worker whose fetch takes 30 seconds to answer.
const REQUEST_TIMEOUT_MS = 20_000

type WatchedOptions = Pick<RunOptions, 'fetcher' | 'signal'>

export interface SourceRun<T> {
  output: T
  // The last request that failed, for a pipeline told to carry on past one.
  failure?: unknown
}

function isFailure(status: number): boolean {
  // Sites answer 404 for a stretch of video nobody commented on.
  return status >= 400 && status !== 404
}

export function sourceBusyError(name: string, retryAt: number): SourceError {
  return new SourceError(
    'sourceBusy',
    `${name} is receiving too many requests`,
    name,
    retryAt
  )
}

/**
 * Watches the requests one source's pipelines send. The first 429 ends the
 * pipeline, so it sends nothing more, and starts the source's cooldown.
 */
export class SourceRequests {
  constructor(
    private readonly config: ProviderConfig,
    private readonly cooldowns: SourceCooldownService,
    private readonly fetchLike: FetchLike
  ) {}

  async run<T>(
    pipeline: (options: WatchedOptions) => Promise<T>,
    cancel?: AbortSignal
  ): Promise<SourceRun<T>> {
    const controller = new AbortController()
    const runSignal = cancel
      ? AbortSignal.any([controller.signal, cancel])
      : controller.signal
    let busy: SourceError | undefined
    let failure: unknown

    const fetcher: FetchLike = async (url, init) => {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      const signal = AbortSignal.any([init?.signal ?? timeout, timeout])
      try {
        const response = await this.fetchLike(url, { ...init, signal })
        if (response.status === TOO_MANY_REQUESTS) {
          const retryAt = await this.cooldowns.start(
            this.config,
            response.headers.get('retry-after')
          )
          busy = sourceBusyError(this.config.name, retryAt)
          controller.abort(busy)
        } else if (isFailure(response.status)) {
          failure = new HttpStatusError(response.status, url)
        }
        return response
      } catch (error) {
        failure = new NetworkError(url, { cause: error })
        throw error
      }
    }

    try {
      const output = await pipeline({ fetcher, signal: runSignal })
      if (busy) {
        throw busy
      }
      cancel?.throwIfAborted()
      return { output, failure }
    } catch (error) {
      throw busy ?? error
    }
  }
}
