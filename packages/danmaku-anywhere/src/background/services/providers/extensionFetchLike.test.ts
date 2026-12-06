import { afterEach, describe, expect, it, vi } from 'vitest'
import { extensionFetchLike } from './extensionFetchLike'

function stubFetch(finalUrl: string) {
  const fetchMock = vi.fn(async () => {
    return {
      status: 200,
      url: finalUrl,
      headers: new Headers(),
      text: async () => 'ok',
      arrayBuffer: async () => new ArrayBuffer(0),
    }
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('extensionFetchLike', () => {
  it('refuses a request to a blocked host without sending it', async () => {
    const fetchMock = stubFetch('https://www.bilibili.com/')

    await expect(
      extensionFetchLike('https://www.bilibili.com/', {})
    ).rejects.toThrow(/not allowed/)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('refuses a response that was redirected to a blocked host', async () => {
    stubFetch('https://cn-1.bilivideo.com/file')

    await expect(
      extensionFetchLike('https://example.com/file', {})
    ).rejects.toThrow(/not allowed/)
  })

  it('returns the response for an allowed host', async () => {
    stubFetch('https://example.com/file')

    const res = await extensionFetchLike('https://example.com/file', {})

    expect(res.status).toBe(200)
    expect(await res.text()).toBe('ok')
  })
})
