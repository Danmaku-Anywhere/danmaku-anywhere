import { describe, expect, it } from 'vitest'
import {
  catalog,
  episodeVideos,
  findEpisode,
  nextEpisode,
  posterScenes,
} from './catalog'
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

  it('names a real video, a poster scene, a weekday and text in both languages for every show', () => {
    for (const show of catalog.shows) {
      for (const text of [show.title, show.synopsis]) {
        expect(text.zh.trim()).not.toBe('')
        expect(text.en.trim()).not.toBe('')
      }
      expect(posterScenes).toContain(show.poster)
      expect(show.airDay).toBeGreaterThanOrEqual(0)
      expect(show.airDay).toBeLessThanOrEqual(6)
      for (const season of show.seasons) {
        for (const episode of season.episodes) {
          expect(episodeVideos(episode)).not.toEqual([])
          for (const video of episodeVideos(episode)) {
            expect(Object.keys(videos)).toContain(video)
          }
          for (const text of [episode.title, episode.synopsis]) {
            expect(text.zh.trim()).not.toBe('')
            expect(text.en.trim()).not.toBe('')
          }
        }
      }
    }
  })

  it('finds an episode by its watch path parts', () => {
    const ref = findEpisode('freelancer', 2, 3)

    expect(ref?.episode.title.en).toBe(
      'A Meeting That Could Have Been an Email'
    )
    expect(findEpisode('freelancer', 2, 6)).toBeUndefined()
  })

  it('moves on to the next episode, then the next season, then stops', () => {
    function after(season: number, episode: number) {
      const ref = findEpisode('freelancer', season, episode)
      if (!ref) {
        throw new Error(`freelancer has no season ${season} episode ${episode}`)
      }
      return nextEpisode(ref)
    }

    expect(after(1, 1)).toMatchObject({ season: { number: 1 }, number: 2 })
    expect(after(1, 7)).toMatchObject({ season: { number: 2 }, number: 1 })
    expect(after(2, 5)).toBeUndefined()
  })
})
