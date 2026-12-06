import { describe, expect, it } from 'vitest'
import { findBlockedHost, isBlockedHost, isBlockedUrl } from './blockedHosts'

describe('isBlockedHost', () => {
  it.each([
    'bilibili.com',
    'www.bilibili.com',
    'WWW.BILIBILI.COM',
    'www.bilibili.com.',
    'x.biliapi.net',
    'x.biliapi.com',
    'i0.hdslb.com',
    'cn-1.bilivideo.com',
  ])('blocks %s', (host) => {
    expect(isBlockedHost(host)).toBe(true)
  })

  it.each([
    'example.com',
    'notbilibili.com',
    'bilibili.com.example.com',
    'hdslb.co',
  ])('allows %s', (host) => {
    expect(isBlockedHost(host)).toBe(false)
  })
})

describe('isBlockedUrl', () => {
  it('reads the hostname of a URL', () => {
    expect(isBlockedUrl('https://www.bilibili.com/x?y=1')).toBe(true)
    expect(isBlockedUrl('https://example.com/?next=www.bilibili.com')).toBe(
      false
    )
  })

  it('treats an unparseable URL as not blocked', () => {
    expect(isBlockedUrl('not a url')).toBe(false)
  })
})

describe('findBlockedHost', () => {
  it('finds a blocked host in the hosts list', () => {
    expect(
      findBlockedHost({ hosts: ['example.com', 'www.bilibili.com'] })
    ).toBe('www.bilibili.com')
  })

  it('finds a blocked host inside a nested URL template', () => {
    const manifest = {
      id: 'renamed',
      hosts: ['example.com'],
      search: {
        steps: [{ request: { url: 'https://s1.hdslb.com/{{query}}' } }],
      },
    }

    expect(findBlockedHost(manifest)).toBe('s1.hdslb.com')
  })

  it('returns undefined for a manifest that only names allowed hosts', () => {
    expect(
      findBlockedHost({
        hosts: ['example.com'],
        version: '1.0.0',
        steps: [{ url: 'https://api.example.com/search' }],
      })
    ).toBeUndefined()
  })
})
