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
// Our proxy sends this with a 429 when it will not pass on this one request.
// Its other answers still come from its own copies.
const QUOTA_REFUSED_HEADER = 'x-ddp-quota-refused'
// The browser stops a service worker whose fetch takes 30 seconds to answer.
const REQUEST_TIMEOUT_MS = 20_000

type ResponseHeaders = Awaited<ReturnType<FetchLike>>['headers']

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

function requestRefusedError(name: string): SourceError {
  return new SourceError('requestRefused', `${name} refused this request`, name)
}

/**
 * Watches the requests one source's pipelines send. The first 429 ends the
 * pipeline, so it sends nothing more, and starts the source's cooldown unless
 * only that request was refused.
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
    let stopped: SourceError | undefined
    let failure: unknown

    const fetcher: FetchLike = async (url, init) => {
      const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      const signal = AbortSignal.any([init?.signal ?? timeout, timeout])
      try {
        const response = await this.fetchLike(url, { ...init, signal })
        if (response.status === TOO_MANY_REQUESTS) {
          stopped = await this.explain(response.headers)
          controller.abort(stopped)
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
      if (stopped) {
        throw stopped
      }
      cancel?.throwIfAborted()
      return { output, failure }
    } catch (error) {
      throw stopped ?? error
    }
  }

  private async explain(headers: ResponseHeaders): Promise<SourceError> {
    const { name } = this.config
    if (headers.get(QUOTA_REFUSED_HEADER)) {
      return requestRefusedError(name)
    }
    const retryAt = await this.cooldowns.start(
      this.config,
      headers.get('retry-after')
    )
    return sourceBusyError(name, retryAt)
  }
}
