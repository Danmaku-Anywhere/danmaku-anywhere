import { describe, expect, it } from 'vitest'
import { catalog } from './catalog'
import { episodeDanmaku } from './danmaku'
import { episodeComments } from './episodeComments'

/**
 * Every episode in the catalog has its own danmaku inside the two-minute
 * video and its own comment section in both languages, so no watch page
 * falls back to an empty player or an empty comment list.
 */

const episodes = catalog.shows.flatMap((show) =>
  show.seasons.flatMap((season) =>
    season.episodes.map((_, index) => ({
      show: show.id,
      season: season.number,
      episode: index + 1,
    }))
  )
)

describe('episode content', () => {
  it.each(episodes)(
    '$show season $season episode $episode has danmaku and comments',
    ({ show, season, episode }) => {
      const lines = episodeDanmaku(show, season, episode)
      expect(lines.length).toBeGreaterThanOrEqual(40)
      for (const line of lines) {
        expect(line.t).toBeGreaterThanOrEqual(0)
        expect(line.t).toBeLessThan(120)
        expect(line.text.trim()).not.toBe('')
      }
      expect(
        episodeComments(show, season, episode, 'zh').length
      ).toBeGreaterThan(0)
      expect(
        episodeComments(show, season, episode, 'en').length
      ).toBeGreaterThan(0)
    }
  )
})
