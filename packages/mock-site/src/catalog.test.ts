import { describe, expect, it } from 'vitest'
import { catalog, findEpisode } from './catalog'
import { videos } from './videos'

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

  it('names a real video, a weekday and text in both languages for every show', () => {
    for (const show of catalog.shows) {
      for (const text of [
        show.title,
        show.parodyOf,
        show.synopsis,
        show.studio,
      ]) {
        expect(text.zh.trim()).not.toBe('')
        expect(text.en.trim()).not.toBe('')
      }
      expect(show.airDay).toBeGreaterThanOrEqual(0)
      expect(show.airDay).toBeLessThanOrEqual(6)
      for (const season of show.seasons) {
        for (const episode of season.episodes) {
          expect(Object.keys(videos)).toContain(episode.video)
        }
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
})
