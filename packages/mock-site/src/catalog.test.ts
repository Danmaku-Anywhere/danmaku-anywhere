import { describe, expect, it } from 'vitest'
import { catalog, featuredEpisode, findEpisode, watchPath } from './catalog'

describe('catalog', () => {
  it('has unique show ids and a featured show that exists', () => {
    const ids = catalog.shows.map(({ id }) => id)

    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain(catalog.featured)
  })

  it('numbers seasons from 1 without gaps and gives every season episodes', () => {
    for (const show of catalog.shows) {
      expect(show.seasons.map(({ number }) => number)).toEqual(
        show.seasons.map((_, index) => index + 1)
      )
      for (const season of show.seasons) {
        expect(season.episodes.length).toBeGreaterThan(0)
      }
    }
  })

  it('finds an episode by its watch path parts', () => {
    const ref = findEpisode('freelancer', 2, 3)

    expect(ref?.episode.title?.en).toBe(
      'A Meeting That Could Have Been an Email'
    )
    expect(findEpisode('freelancer', 2, 4)).toBeUndefined()
  })

  it('lands on the first episode of the featured show', () => {
    expect(watchPath(featuredEpisode())).toBe(`/watch/${catalog.featured}/1/1`)
  })
})
