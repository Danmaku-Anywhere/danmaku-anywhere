import { runTask } from '@danmaku-anywhere/backend-sdk/genAi'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  type AddressState,
  SLOW_ANSWER_MS,
  stubApiNetwork,
} from '@/tests/fakeApiNetwork'
import { silentLogger } from '@/tests/silentLogger'
import { ApiAddressService } from './ApiAddressService'

const MAIN = 'https://api.danmaku.weeblify.app'
const SECOND = 'https://danmaku-api.weeblify.app'
const WEBSITE = 'https://danmaku.weeblify.app/api'

const GIVE_UP_MS = 6000

function stubAddresses(main: AddressState, second: AddressState = 'up') {
  return stubApiNetwork({ [MAIN]: main, [SECOND]: second, [WEBSITE]: 'up' })
}

// A new instance starts with nothing but storage.session, like a service worker
// that was stopped and started again.
function startWorker() {
  return new ApiAddressService(silentLogger)
}

async function textOf(response: Promise<Response>) {
  return (await response).text()
}

beforeEach(() => {
  vi.stubEnv('VITE_PROXY_URL', MAIN)
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('ApiAddressService GET requests', () => {
  it('stays on the main address and checks nothing while it answers', async () => {
    const network = stubAddresses('up')

    expect(await textOf(startWorker().fetch(`${MAIN}/ddp/v1?path=a`))).toBe(
      'ok'
    )

    expect(network.urls()).toEqual([`${MAIN}/ddp/v1?path=a`])
    expect(network.checked).toEqual([])
  })

  it('moves to the next address when the main one hangs, and only the first request waits', async () => {
    const network = stubAddresses('hangs')
    const service = startWorker()

    const first = service.fetch(`${MAIN}/ddp/v1?path=a`)
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    expect(await textOf(first)).toBe('ok')

    expect(await textOf(service.fetch(`${MAIN}/ddp/v1?path=b`))).toBe('ok')
    expect(network.urls()).toEqual([
      `${MAIN}/ddp/v1?path=a`,
      `${SECOND}/ddp/v1?path=a`,
      `${SECOND}/ddp/v1?path=b`,
    ])
  })

  it('moves at once when the main address fails fast', async () => {
    const network = stubAddresses('refuses')

    const response = await startWorker().fetch(`${MAIN}/manifest`)

    expect(await response.text()).toBe('ok')
    expect(network.urls()).toEqual([`${MAIN}/manifest`, `${SECOND}/manifest`])
  })

  it('keeps the path of an address that has one, for a URL object too', async () => {
    const network = stubAddresses('refuses', 'refuses')

    await startWorker().fetch(new URL(`${MAIN}/auth/get-session?a=1`))

    expect(network.urls().at(-1)).toBe(`${WEBSITE}/auth/get-session?a=1`)
  })

  it('waits for a slow answer when the address is reachable', async () => {
    const network = stubAddresses('slow')

    const response = startWorker().fetch(`${MAIN}/ddp/v1?path=a`)
    await vi.advanceTimersByTimeAsync(SLOW_ANSWER_MS)

    expect(await textOf(response)).toBe('ok')
    expect(network.urls()).toEqual([`${MAIN}/ddp/v1?path=a`])
  })

  it('keeps the address and the original error when nothing is reachable', async () => {
    const network = stubApiNetwork({
      [MAIN]: 'refuses',
      [SECOND]: 'refuses',
      [WEBSITE]: 'refuses',
    })
    const service = startWorker()

    await expect(service.fetch(`${MAIN}/manifest`)).rejects.toThrow(
      'Failed to fetch'
    )

    network.states[MAIN] = 'up'
    await service.fetch(`${MAIN}/manifest`)
    expect(network.urls()).toEqual([`${MAIN}/manifest`, `${MAIN}/manifest`])
  })

  it('passes over an address where something else answers', async () => {
    const network = stubAddresses('refuses', 'website')

    await startWorker().fetch(`${MAIN}/manifest`)

    expect(network.urls()).toEqual([`${MAIN}/manifest`, `${WEBSITE}/manifest`])
  })

  it('does not switch on a server error', async () => {
    const network = stubApiNetwork(
      { [MAIN]: 'up', [SECOND]: 'up', [WEBSITE]: 'up' },
      () => new Response('down', { status: 503 })
    )

    const response = await startWorker().fetch(`${MAIN}/manifest`)

    expect(response.status).toBe(503)
    expect(network.urls()).toEqual([`${MAIN}/manifest`])
    expect(network.checked).toEqual([])
  })

  it('does not treat a cancelled request as a failure', async () => {
    const network = stubAddresses('hangs')
    const controller = new AbortController()

    const response = startWorker().fetch(`${MAIN}/manifest`, {
      signal: controller.signal,
    })
    const rejected = expect(response).rejects.toThrow('cancelled')
    await vi.advanceTimersByTimeAsync(1000)
    controller.abort(new Error('cancelled'))

    await rejected
    expect(network.checked).toEqual([])
  })

  it('stops looking for another address once the request is cancelled', async () => {
    const network = stubAddresses('hangs')
    const controller = new AbortController()

    const response = startWorker().fetch(`${MAIN}/manifest`, {
      signal: controller.signal,
    })
    const rejected = expect(response).rejects.toThrow('cancelled')
    await vi.advanceTimersByTimeAsync(4000)
    controller.abort(new Error('cancelled'))

    await rejected
    expect(network.urls()).toEqual([`${MAIN}/manifest`])
  })

  it('shares one check between requests that fail together', async () => {
    const network = stubAddresses('hangs')
    const service = startWorker()

    const responses = Promise.all(
      ['a', 'b', 'c'].map((path) => service.fetch(`${MAIN}/${path}`))
    )
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    await responses

    expect(network.checked).toEqual([`${MAIN}/`, `${SECOND}/`, `${WEBSITE}/`])
  })
})

describe('ApiAddressService POST requests', () => {
  it('finds a working address before the first one is sent', async () => {
    const network = stubAddresses('hangs')

    const response = startWorker().fetch(`${MAIN}/llm`, { method: 'POST' })
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    await response

    expect(network.sent).toEqual([{ method: 'POST', url: `${SECOND}/llm` }])
  })

  it('never sends a failed one again, and checks before the next', async () => {
    const network = stubAddresses('up')
    const service = startWorker()
    await service.fetch(`${MAIN}/first`, { method: 'POST' })

    network.states[MAIN] = 'refuses'
    await expect(
      service.fetch(`${MAIN}/second`, { method: 'POST' })
    ).rejects.toThrow('Failed to fetch')
    await service.fetch(`${MAIN}/third`, { method: 'POST' })

    expect(network.urls()).toEqual([
      `${MAIN}/first`,
      `${MAIN}/second`,
      `${SECOND}/third`,
    ])
  })

  it('waits for a check that another request started', async () => {
    const network = stubAddresses('up')
    const service = startWorker()
    await service.fetch(`${MAIN}/backup`, { method: 'POST' })
    network.states[MAIN] = 'hangs'

    const get = service.fetch(`${MAIN}/ddp/v1?path=a`)
    await vi.advanceTimersByTimeAsync(4000)
    const post = service.fetch(`${MAIN}/backup`, { method: 'POST' })
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    await Promise.all([get, post])

    const posts = network.sent.filter(({ method }) => method === 'POST')
    expect(posts.map(({ url }) => url)).toEqual([
      `${MAIN}/backup`,
      `${SECOND}/backup`,
    ])
  })

  it('checks once for a worker that sends several', async () => {
    const network = stubAddresses('up')
    const service = startWorker()

    await service.fetch(`${MAIN}/first`, { method: 'POST' })
    await service.fetch(`${MAIN}/second`, { method: 'POST' })

    expect(network.checked).toHaveLength(3)
  })
})

describe('ApiAddressService across worker restarts', () => {
  it('starts on the address the last worker switched to', async () => {
    const network = stubAddresses('refuses')
    await startWorker().fetch(`${MAIN}/first`)

    await startWorker().fetch(`${MAIN}/second`)

    expect(network.urls()).toEqual([
      `${MAIN}/first`,
      `${SECOND}/first`,
      `${SECOND}/second`,
    ])
  })
})

describe('ApiAddressService and the backend SDK', () => {
  it('points the SDK at a working address before the call', async () => {
    const network = stubAddresses('hangs')

    const call = startWorker().runSdkCall(() => runTask('extractTitle', 'x'))
    await vi.advanceTimersByTimeAsync(GIVE_UP_MS)
    await call

    expect(network.sent).toEqual([
      { method: 'POST', url: `${SECOND}/llm/v2/run` },
    ])
  })
})

describe('ApiAddressService requests it leaves alone', () => {
  it.each([
    'https://dandan.example.com/api/v2/comment/1',
    'http://192.168.1.10:9321/api/v2/comment/1',
    `${MAIN}.example.com/ddp`,
    'https://danmaku.weeblify.app/local',
  ])('sends %s as it is after a switch', async (url) => {
    const network = stubAddresses('refuses')
    const service = startWorker()
    await service.fetch(`${MAIN}/manifest`)

    await service.fetch(url)

    expect(network.urls().at(-1)).toBe(url)
  })

  it('sends plain requests from a build with no other addresses', async () => {
    vi.stubEnv('VITE_PROXY_URL', 'https://api.danmaku.test')
    const network = stubApiNetwork({ 'https://api.danmaku.test': 'refuses' })
    const service = startWorker()

    await expect(
      service.fetch('https://api.danmaku.test/manifest')
    ).rejects.toThrow('Failed to fetch')
    await expect(
      service.fetch('https://api.danmaku.test/llm', { method: 'POST' })
    ).rejects.toThrow('Failed to fetch')

    expect(network.sent).toHaveLength(2)
    expect(network.checked).toEqual([])
    expect(vi.getTimerCount()).toBe(0)
  })
})
