import { injectable } from 'inversify'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ExtStorageService } from '@/common/storage/ExtStorageService'

const DEFAULT_COOLDOWN_MS = 10 * 60_000
const MAX_COOLDOWN_MS = 24 * 60 * 60_000

export type SourceIdentity = Pick<ProviderConfig, 'id' | 'configValues'>

// Pointing a source at another server starts it afresh.
function keyOf({ id, configValues }: SourceIdentity): string {
  return JSON.stringify([id, configValues.baseUrl ?? null])
}

function retryAfterMs(retryAfter: string | undefined, now: number): number {
  const text = retryAfter?.trim() ?? ''
  const wait = /^\d+$/.test(text) ? Number(text) * 1000 : Date.parse(text) - now
  if (Number.isNaN(wait)) {
    return DEFAULT_COOLDOWN_MS
  }
  return Math.min(Math.max(wait, 0), MAX_COOLDOWN_MS)
}

/**
 * Remembers which sources answered 429 and until when automatic work leaves
 * them alone. Kept in session storage, so it outlives the service worker.
 */
@injectable('Singleton')
export class SourceCooldownService {
  private readonly store = new ExtStorageService<Record<string, number>>(
    'sourceCooldowns',
    { storageType: 'session' }
  )

  async start(source: SourceIdentity, retryAfter?: string): Promise<number> {
    const now = Date.now()
    const until = now + retryAfterMs(retryAfter, now)
    const active = Object.entries((await this.store.read()) ?? {}).filter(
      ([, end]) => end > now
    )
    await this.store.set({
      ...Object.fromEntries(active),
      [keyOf(source)]: until,
    })
    return until
  }

  async activeUntil(source: SourceIdentity): Promise<number | undefined> {
    const until = (await this.store.read())?.[keyOf(source)]
    return until !== undefined && until > Date.now() ? until : undefined
  }
}
