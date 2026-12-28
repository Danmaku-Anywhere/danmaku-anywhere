import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProviderConfig } from '@/tests/factories'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { SourceCooldownService } from './SourceCooldownService'

const NOW = Date.parse('2026-01-01T00:00:00Z')
const MINUTE = 60_000
const HOUR = 60 * MINUTE

const source = makeProviderConfig({ id: 'a' })

describe('SourceCooldownService', () => {
  beforeEach(() => {
    installFakePlatform()
    vi.useFakeTimers({ now: NOW, toFake: ['Date'] })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it.each([
    ['seconds', '120', 2 * MINUTE],
    ['a date', 'Thu, 01 Jan 2026 01:00:00 GMT', HOUR],
    ['nothing', undefined, 10 * MINUTE],
    ['something unreadable', 'soon', 10 * MINUTE],
    ['more than a day', '999999999', 24 * HOUR],
  ])('waits as long as %s says', async (_name, retryAfter, wait) => {
    const service = new SourceCooldownService()

    expect(await service.start(source, retryAfter)).toBe(NOW + wait)

    vi.setSystemTime(NOW + wait - 1)
    expect(await service.activeUntil(source)).toBe(NOW + wait)
    vi.setSystemTime(NOW + wait)
    expect(await service.activeUntil(source)).toBeUndefined()
  })

  it('outlives the service worker', async () => {
    await new SourceCooldownService().start(source, '60')

    expect(await new SourceCooldownService().activeUntil(source)).toBe(
      NOW + MINUTE
    )
  })

  it('leaves other sources, and the same source on another server, alone', async () => {
    const service = new SourceCooldownService()
    await service.start(source, '60')

    expect(
      await service.activeUntil(makeProviderConfig({ id: 'b' }))
    ).toBeUndefined()
    expect(
      await service.activeUntil({
        ...source,
        configValues: { baseUrl: 'https://other.example' },
      })
    ).toBeUndefined()
  })
})
