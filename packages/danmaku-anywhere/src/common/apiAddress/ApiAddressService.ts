import { configureApiStore } from '@danmaku-anywhere/backend-sdk'
import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import { getApiAddresses } from './apiAddresses'

const SLOW_REQUEST_MS = 3000
const CHECK_TIMEOUT_MS = 3000

interface RequestOptions {
  method?: string
  signal?: AbortSignal | null
}

// Both a `Response` and what `extensionFetchLike` returns.
interface Answer {
  headers: { get(name: string): string | null | undefined }
}

type Send<T> = (url: string, signal: AbortSignal | undefined) => Promise<T>

type Outcome = 'answered' | 'failed' | 'waiting'

function outcomeWithin(
  sent: Promise<unknown>,
  timeoutMs: number
): Promise<Outcome> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve('waiting'), timeoutMs)
    function settle(outcome: Outcome) {
      clearTimeout(timer)
      resolve(outcome)
    }
    sent.then(
      () => settle('answered'),
      () => settle('failed')
    )
  })
}

function followSignal(signal: AbortSignal | null | undefined): AbortController {
  const controller = new AbortController()
  if (signal?.aborted) {
    controller.abort(signal.reason)
  }
  signal?.addEventListener('abort', () => controller.abort(signal.reason), {
    once: true,
  })
  return controller
}

// A website or a block page can answer at an address too, so only our server's
// own header counts. The name is in lowercase for the plain map that
// `extensionFetchLike` returns.
function isFromOurServer({ headers }: Answer): boolean {
  return headers.get('x-powered-by') === 'DanmakuAnywhere'
}

async function isOurServer(address: string): Promise<boolean> {
  const controller = new AbortController()
  const sent = fetch(`${address}/`, {
    cache: 'no-store',
    credentials: 'omit',
    signal: controller.signal,
  })
  if ((await outcomeWithin(sent, CHECK_TIMEOUT_MS)) !== 'answered') {
    controller.abort()
    return false
  }
  return isFromOurServer(await sent)
}

/**
 * Sends requests for our API to an address that works on the user's network.
 * The rest of the extension keeps using the build's own address, also in saved
 * settings, and it is replaced here as a request goes out.
 *
 * The background must be the only user: it holds the address in memory.
 */
@injectable('Singleton')
export class ApiAddressService {
  private readonly logger: ILogger
  private readonly store = new ExtStorageService<string>('apiAddress', {
    storageType: 'session',
  })
  private readonly addresses = getApiAddresses()
  private active = this.addresses[0]
  private confirmed = false
  private loading: Promise<void> | null = null
  private checking: Promise<void> | null = null

  constructor(@inject(LoggerSymbol) logger: ILogger) {
    this.logger = logger.sub('[ApiAddressService]')
  }

  /** A drop-in for `fetch`, but a `Request` keeps the address it was made with. */
  fetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
    if (input instanceof Request) {
      return fetch(input, init)
    }
    return this.request(String(input), init ?? {}, (url, signal) =>
      fetch(url, { ...init, signal })
    )
  }

  /**
   * Calls `send` with the URL to use. A GET may be sent a second time, to
   * another address; its first signal is then aborted.
   */
  async request<T extends Answer>(
    url: string,
    { method = 'GET', signal }: RequestOptions,
    send: Send<T>
  ): Promise<T> {
    const path = this.getPath(url)
    if (path === null) {
      return send(url, signal ?? undefined)
    }
    await this.load()
    if (method.toUpperCase() === 'GET') {
      return this.sendGet(path, signal, send)
    }
    await this.confirm()
    return this.forgetIfFailed(() =>
      send(`${this.active}${path}`, signal ?? undefined)
    )
  }

  /**
   * Runs a call of the backend SDK, which picks its address from its own store
   * and never times out.
   */
  async runSdkCall<T>(call: () => Promise<T>): Promise<T> {
    if (!this.hasFallbacks()) {
      return call()
    }
    await this.load()
    await this.confirm()
    return this.forgetIfFailed(call)
  }

  private hasFallbacks(): boolean {
    return this.addresses.length > 1
  }

  private getPath(url: string): string | null {
    if (!this.hasFallbacks()) {
      return null
    }
    // One address can be the start of another, and the longer one is meant.
    const address = this.addresses
      .filter((known) => url === known || url.startsWith(`${known}/`))
      .sort((a, b) => b.length - a.length)
      .at(0)
    return address === undefined ? null : url.slice(address.length)
  }

  private async sendGet<T extends Answer>(
    path: string,
    signal: AbortSignal | null | undefined,
    send: Send<T>
  ): Promise<T> {
    const address = this.active
    const controller = followSignal(signal)
    const sent = send(`${address}${path}`, controller.signal)
    const accepted = sent.then((answer) => this.accept(address, answer))
    const outcome = await outcomeWithin(accepted, SLOW_REQUEST_MS)
    if (outcome === 'answered' || signal?.aborted) {
      return sent
    }

    const search = this.replace(address)
    const next = await Promise.race([
      search,
      accepted.then(
        () => address,
        () => (signal?.aborted ? address : search)
      ),
    ])
    if (next === address) {
      return sent
    }
    controller.abort()
    return send(`${next}${path}`, signal ?? undefined)
  }

  // A fallback can stop being our server after the switch, and the main address
  // may work again by then.
  private accept(address: string, answer: Answer): void {
    if (address !== this.addresses[0] && !isFromOurServer(answer)) {
      throw new Error(`${address} is no longer our server`)
    }
  }

  // Another request may have switched already while this one was waiting.
  private async replace(address: string): Promise<string> {
    if (this.active === address) {
      await this.check()
    }
    return this.active
  }

  private async confirm(): Promise<void> {
    if (this.checking || !this.confirmed) {
      await this.check()
    }
  }

  private async forgetIfFailed<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call()
    } catch (e) {
      this.confirmed = false
      throw e
    }
  }

  private check(): Promise<void> {
    this.checking ??= this.runCheck().finally(() => {
      this.checking = null
    })
    return this.checking
  }

  private async runCheck(): Promise<void> {
    const others = this.addresses.filter((address) => address !== this.active)
    const checks = [this.active, ...others].map((address) => ({
      address,
      reachable: isOurServer(address),
    }))
    for (const { address, reachable } of checks) {
      if (await reachable) {
        this.confirmed = true
        await this.switchTo(address)
        return
      }
    }
    this.confirmed = false
    this.logger.warn('No API address is reachable')
  }

  private async switchTo(address: string): Promise<void> {
    if (address === this.active) {
      return
    }
    this.logger.info(`Switching API address to ${address}`)
    this.use(address)
    try {
      await this.store.set(address)
    } catch (e) {
      this.logger.warn('Failed to save the API address', e)
    }
  }

  private load(): Promise<void> {
    this.loading ??= this.restore()
    return this.loading
  }

  private async restore(): Promise<void> {
    try {
      const saved = await this.store.read()
      if (saved && this.addresses.includes(saved)) {
        this.use(saved)
      }
    } catch (e) {
      this.logger.warn('Failed to read the saved API address', e)
    }
  }

  private use(address: string): void {
    this.active = address
    configureApiStore({ baseUrl: address })
  }
}
