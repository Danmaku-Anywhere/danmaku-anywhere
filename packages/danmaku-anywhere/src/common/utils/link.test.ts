import { describe, expect, it } from 'vitest'
import { isExplicitLink, isLink, withUrlScheme } from './link'

describe('withUrlScheme', () => {
  it('adds https to a link pasted without a scheme', () => {
    expect(withUrlScheme(' www.example.com/x ')).toBe(
      'https://www.example.com/x'
    )
  })

  it('keeps an existing http or https scheme', () => {
    expect(withUrlScheme('http://localhost:8080/a')).toBe(
      'http://localhost:8080/a'
    )
  })
})

describe('isLink', () => {
  it.each([
    'https://v.example.org/x/cover/abc.html',
    'http://localhost:8080/play/1',
    'www.example.com/series/md1',
    'v.example.org/x/cover/abc.html',
  ])('accepts %s', (text) => {
    expect(isLink(text)).toBe(true)
  })

  it.each([
    '',
    'frieren',
    'Dr.STONE',
    'sousou no frieren.mkv',
    'localhost/play/1',
    'ftp://example.com/file',
  ])('rejects %s', (text) => {
    expect(isLink(text)).toBe(false)
  })
})

describe('isExplicitLink', () => {
  it.each([
    'https://v.example.org/x/cover/abc.html',
    'http://localhost:8080/play/1',
    'www.example.com/series/md1',
  ])('accepts %s', (text) => {
    expect(isExplicitLink(text)).toBe(true)
  })

  it.each([
    'v.example.org/x/cover/abc.html',
    'Re.Zero/2',
    'Fate/Zero',
    'frieren',
  ])('leaves %s to the sources', (text) => {
    expect(isExplicitLink(text)).toBe(false)
  })
})
