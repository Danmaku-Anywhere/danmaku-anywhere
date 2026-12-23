import { describe, expect, it } from 'vitest'
import { catalog, episodeSeconds, type Lang } from './catalog'
import comments from './comments.json'
import { episodeDanmaku } from './danmaku'
import danmaku from './danmaku.json'
import { episodeComments } from './episodeComments'

/**
 * Every episode in the catalog, and nothing else, has its own danmaku inside
 * its two-minute videos and its own comment section in both languages. The
 * text is generated, so it is also checked for the ways generation goes
 * wrong: links, stray scripts, doubled punctuation, the wrong language and
 * timestamps the video does not have.
 */

const LANGS: Lang[] = ['zh', 'en']
const HAN = /\p{Script=Han}/u
const BROKEN =
  /https?:|，，|, ,|\p{Script=Cyrillic}|\p{Script=Hangul}|\p{Extended_Pictographic}|\d:\d\d/u

const episodes = catalog.shows.flatMap((show) =>
  show.seasons.flatMap((season) =>
    season.episodes.map((item, index) => ({
      show: show.id,
      season: season.number,
      episode: index + 1,
      seconds: episodeSeconds(item),
    }))
  )
)

describe('episode content', () => {
  it('has entries for exactly the catalog episodes', () => {
    const keys = episodes
      .map(({ show, season, episode }) => `${show}/${season}/${episode}`)
      .sort()

    expect(Object.keys(danmaku).sort()).toEqual(keys)
    expect(Object.keys(comments).sort()).toEqual(keys)
  })

  it.each(episodes)(
    '$show season $season episode $episode has clean danmaku and comments',
    ({ show, season, episode, seconds }) => {
      const lines = episodeDanmaku(show, season, episode)
      expect(lines.length).toBeGreaterThanOrEqual(40)
      for (const { t, text } of lines) {
        expect(t).toBeGreaterThanOrEqual(0)
        expect(t).toBeLessThan(seconds)
        expect(text.trim()).not.toBe('')
        expect(text).not.toMatch(BROKEN)
      }
      for (const lang of LANGS) {
        const section = episodeComments(show, season, episode, lang)
        expect(section.length).toBeGreaterThanOrEqual(5)
        for (const { name, text } of section) {
          expect(`${name} ${text}`).not.toMatch(BROKEN)
          expect(HAN.test(text)).toBe(lang === 'zh')
        }
      }
    }
  )
})
