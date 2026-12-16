import { describe, expect, it } from 'vitest'
import { parseRoute } from './router'

describe('parseRoute', () => {
  it.each([
    ['/', { name: 'home' }],
    ['/home', { name: 'home' }],
    ['/series/blue-sock', { name: 'series', showId: 'blue-sock' }],
    [
      '/watch/freelancer/2/3',
      { name: 'watch', showId: 'freelancer', season: 2, episode: 3 },
    ],
    ['/watch/freelancer/two/3', { name: 'notFound' }],
    ['/watch/freelancer/1', { name: 'notFound' }],
  ])('reads %s', (pathname, route) => {
    expect(parseRoute(pathname)).toEqual(route)
  })
})
