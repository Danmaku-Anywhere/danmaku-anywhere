import { HostNotAllowedError } from '@danmaku-anywhere/dango'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createManifestFetchLike } from './extensionFetchLike'

function respondFrom(finalUrl: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => {
      const res = new Response('{}', { status: 200 })
      Object.defineProperty(res, 'url', { value: finalUrl })
      return res
    })
  )
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise
  } catch (e) {
    return e
  }
  throw new Error('expected the fetch to be rejected')
}

describe('createManifestFetchLike', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('rejects a public host that redirects onto the local network', async () => {
    respondFrom('http://192.168.1.10/admin')
    const fetcher = createManifestFetchLike(['*'])

    const error = await rejection(fetcher('https://public.example/api'))

    expect(error).toBeInstanceOf(HostNotAllowedError)
    expect(error).toMatchObject({
      code: 'private-host-blocked',
      url: 'http://192.168.1.10/admin',
    })
  })

  it('rejects a redirect to a host outside the manifest allowlist', async () => {
    respondFrom('https://elsewhere.example/api')
    const fetcher = createManifestFetchLike(['*.allowed.example'])

    const error = await rejection(fetcher('https://api.allowed.example/x'))

    expect(error).toMatchObject({ code: 'host-not-allowed' })
  })

  it('follows a redirect that stays within the allowlist', async () => {
    respondFrom('https://cdn.allowed.example/x')
    const fetcher = createManifestFetchLike(['*.allowed.example'])

    const res = await fetcher('https://api.allowed.example/x')

    expect(res.status).toBe(200)
  })

  it('follows a redirect between local hosts once the engine allowed the first one', async () => {
    respondFrom('http://localhost:7766/api/v2/search')
    const fetcher = createManifestFetchLike(['*'])

    const res = await fetcher('http://127.0.0.1:7766/api/v2/search')

    expect(res.status).toBe(200)
  })

  it('does not treat a lookalike suffix as an allowed subdomain', async () => {
    respondFrom('https://evilallowed.example/x')
    const fetcher = createManifestFetchLike(['*.allowed.example'])

    const error = await rejection(fetcher('https://api.allowed.example/x'))

    expect(error).toMatchObject({ code: 'host-not-allowed' })
  })

  it('rejects a local host that redirects off the allowlist', async () => {
    respondFrom('https://elsewhere.example/x')
    const fetcher = createManifestFetchLike(['localhost'])

    const error = await rejection(fetcher('http://localhost:7766/x'))

    expect(error).toMatchObject({ code: 'host-not-allowed' })
  })
})
