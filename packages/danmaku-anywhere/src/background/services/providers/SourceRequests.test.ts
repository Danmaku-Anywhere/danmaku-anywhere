import type { FetchLike } from '@danmaku-anywhere/dango'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeProviderConfig } from '@/tests/factories'
import { makeHttpResponse } from '@/tests/makeHttpResponse'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { SourceCooldownService } from './SourceCooldownService'
import { SourceRequests } from './SourceRequests'

/**
 * SourceRequests hands a pipeline the fetcher it must use. A 429 ends the run
 * with a busy error and starts the cooldown, even when the pipeline carries on
 * past failed requests; other failures are reported next to the output.
 */

const config = makeProviderConfig({ name: 'Test source' })

function build(respond: FetchLike) {
  const fetchLike = vi.fn(respond)
  const cooldowns = new SourceCooldownService()
  return {
    fetchLike,
    cooldowns,
    requests: new SourceRequests(config, cooldowns, fetchLike),
  }
}

describe('SourceRequests', () => {
  beforeEach(() => {
    installFakePlatform()
  })

  it('ends the run at the first 429 and remembers when to come back', async () => {
    const { requests, cooldowns, fetchLike } = build(async () =>
      makeHttpResponse(429, { 'retry-after': '60' })
    )

    const run = requests.run(async ({ fetcher, signal }) => {
      for (let segment = 0; segment < 3 && !signal?.aborted; segment++) {
        await fetcher?.(`https://source.example/${segment}`)
      }
      return []
    })

    await expect(run).rejects.toMatchObject({
      problem: 'sourceBusy',
      sourceName: 'Test source',
    })
    expect(fetchLike).toHaveBeenCalledTimes(1)
    expect(await cooldowns.activeUntil(config)).toBeGreaterThan(Date.now())
  })

  it('starts no cooldown when only this request was refused', async () => {
    const { requests, cooldowns } = build(async () =>
      makeHttpResponse(429, {
        'retry-after': '40000',
        'x-ddp-quota-refused': 'refused',
      })
    )

    const run = requests.run(async ({ fetcher }) => {
      await fetcher?.('https://source.example/comments')
      return []
    })

    await expect(run).rejects.toMatchObject({
      problem: 'requestRefused',
      sourceName: 'Test source',
    })
    expect(await cooldowns.activeUntil(config)).toBeUndefined()
  })

  it.each([
    [500, true],
    [403, true],
    [404, false],
    [200, false],
  ])('treats status %i as a failure: %s', async (status, failed) => {
    const { requests } = build(async () => makeHttpResponse(status))

    const { output, failure } = await requests.run(async ({ fetcher }) => {
      await fetcher?.('https://source.example/')
      return 'output'
    })

    expect(output).toBe('output')
    expect(failure !== undefined).toBe(failed)
  })

  it('reports a request that never got an answer', async () => {
    const { requests } = build(async () => {
      throw new TypeError('Failed to fetch')
    })

    const { failure } = await requests.run(async ({ fetcher }) => {
      await fetcher?.('https://source.example/')?.catch(() => undefined)
      return []
    })

    expect(failure).toMatchObject({ name: 'NetworkError' })
  })

  it('sends nothing more once the caller cancels', async () => {
    const { requests, fetchLike } = build(async () => makeHttpResponse(200))
    const cancel = new AbortController()

    const run = requests.run(async ({ fetcher, signal }) => {
      for (let segment = 0; segment < 3 && !signal?.aborted; segment++) {
        await fetcher?.(`https://source.example/${segment}`)
        cancel.abort()
      }
      return ['partial']
    }, cancel.signal)

    await expect(run).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetchLike).toHaveBeenCalledTimes(1)
  })
})
