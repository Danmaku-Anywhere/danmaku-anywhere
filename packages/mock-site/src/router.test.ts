import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { landingPath, parseRoute } from './router'

describe('parseRoute', () => {
  it.each([
    ['/', { name: 'home' }],
    ['/home', { name: 'home' }],
    ['/series/high-queue', { name: 'series', showId: 'high-queue' }],
    [
      '/watch/freelancer/2/3',
      { name: 'watch', showId: 'freelancer', season: 2, episode: 3, part: 1 },
    ],
    [
      '/watch/freelancer/1/3/2',
      { name: 'watch', showId: 'freelancer', season: 1, episode: 3, part: 2 },
    ],
    ['/watch/freelancer/1/3/0', { name: 'notFound' }],
    ['/watch/freelancer/two/3', { name: 'notFound' }],
    ['/watch/freelancer/01/0x1', { name: 'notFound' }],
    ['/watch/freelancer/1', { name: 'notFound' }],
  ])('reads %s', (pathname, route) => {
    expect(parseRoute(pathname)).toEqual(route)
  })
})

describe('landingPath', () => {
  it('sends the bare root to the featured episode and leaves other paths alone', () => {
    expect(landingPath('/')).toBe(`/watch/${catalog.featured}/1/1`)
    expect(landingPath('/home')).toBeUndefined()
    expect(landingPath('/watch/freelancer/2/3')).toBeUndefined()
  })
})
