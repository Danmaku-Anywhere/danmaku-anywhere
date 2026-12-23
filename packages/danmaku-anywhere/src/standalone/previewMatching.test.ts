import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  narrowCandidates,
  parseSeasonNumber,
  rankBySeason,
} from '@/common/anime/seasonRank'
import { extractMediaInfo } from '@/content/controller/danmaku/integration/xPathPolicyOps/extractMediaInfo'
import { installMockNetwork } from './mockNetwork'
import { catalogSeasons } from './previewDandanplay'
import { previewIntegration } from './seedStandalone'

/**
 * Every show the mock site lists, in both languages, goes from the watch
 * page's text through the extension's own title parser, the mock DanDanPlay
 * search and the season ranking to exactly its own season, and that season
 * lists the episode the page shows. A catalog title the parser mangles, or
 * one that collides with another show, fails here.
 */

const BACKEND = 'https://api.preview.invalid'

interface SearchResult {
  animeId: number
  bangumiId: string
  animeTitle: string
  episodeCount: number
}

function textNode(text: string) {
  const element = document.createElement('span')
  element.textContent = text
  return element
}

async function ddp<T>(path: string): Promise<T> {
  return (await fetch(`${BACKEND}/ddp/api/v2/${path}`)).json() as Promise<T>
}

const cases = catalogSeasons.flatMap((entry) =>
  (['zh', 'en'] as const).map((lang) => ({
    title: entry.show.title[lang],
    seasonNumber: entry.seasonNumber,
    episode: entry.episodes.length,
    animeId: entry.animeId,
  }))
)

describe('preview matching', () => {
  const realFetch = globalThis.fetch

  beforeEach(() => {
    installMockNetwork(BACKEND)
  })

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it.each(cases)(
    'matches $title season $seasonNumber episode $episode',
    async ({ title, seasonNumber, episode, animeId }) => {
      const extracted = extractMediaInfo(
        {
          title: textNode(title),
          season: textNode(String(seasonNumber)),
          episode: textNode(String(episode)),
          episodeTitle: null,
        },
        previewIntegration().policy
      )
      if (!extracted.success) {
        throw new Error(extracted.error)
      }
      const { mediaInfo } = extracted
      expect(mediaInfo.title).toBe(title)

      const { animes } = await ddp<{ animes: SearchResult[] }>(
        `search/anime?keyword=${encodeURIComponent(mediaInfo.title)}`
      )
      const wanted = parseSeasonNumber(mediaInfo.seasonDecorator ?? '')
      const { matches } = rankBySeason(
        animes.map((anime) => ({ ...anime, title: anime.animeTitle })),
        wanted ?? 1
      )
      const [chosen, ...others] = narrowCandidates(matches, mediaInfo.episode)
      expect(others).toEqual([])
      expect(chosen.animeId).toBe(animeId)

      const { bangumi } = await ddp<{
        bangumi: { episodes: { episodeNumber: string }[] }
      }>(`bangumi/${chosen.bangumiId}`)
      expect(bangumi.episodes.map((item) => item.episodeNumber)).toContain(
        String(mediaInfo.episode)
      )
    }
  )
})
