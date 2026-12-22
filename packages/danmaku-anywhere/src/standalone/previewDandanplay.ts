import {
  catalog,
  episodeSeconds,
  type Lang,
  type Show,
} from '@danmaku-anywhere/mock-site/catalog'
import { episodeDanmaku } from '@danmaku-anywhere/mock-site/danmaku'
import ddpBangumi from '../../e2e/fixtures/ddp-bangumi.json'
import ddpSearch from '../../e2e/fixtures/ddp-search.json'
import { createPreviewComments } from './previewComments'

// Ids above the fixture's range, so a catalog season never collides with
// the e2e show the fixtures describe. They come from the show id rather than
// its position, because a long-lived preview keeps title mappings keyed by
// them across catalog edits.
const FIRST_ANIME_ID = 900_000

function showSlot(showId: string) {
  let hash = 0
  for (const char of showId) {
    hash = (hash * 31 + char.charCodeAt(0)) % 9973
  }
  return hash
}

interface CatalogSeason {
  animeId: number
  show: Show
  seasonNumber: number
  episodes: Show['seasons'][number]['episodes']
}

export const catalogSeasons: CatalogSeason[] = catalog.shows.flatMap((show) =>
  show.seasons.map((season) => ({
    animeId: FIRST_ANIME_ID + showSlot(show.id) * 10 + season.number,
    show,
    seasonNumber: season.number,
    episodes: season.episodes,
  }))
)

function seasonTitle({ show, seasonNumber }: CatalogSeason, lang: Lang) {
  if (seasonNumber === 1) {
    return show.title[lang]
  }
  if (lang === 'zh') {
    return `${show.title.zh} 第${seasonNumber}季`
  }
  return `${show.title.en} Season ${seasonNumber}`
}

function matchesKeyword(title: string, keyword: string) {
  const a = title.toLowerCase()
  const b = keyword.toLowerCase()
  return a.includes(b) || b.includes(a)
}

function search(keyword: string) {
  if (!keyword.trim()) {
    return { ...ddpSearch, animes: [] }
  }
  const animes = []
  for (const entry of catalogSeasons) {
    const lang = (['zh', 'en'] as const).find((candidate) =>
      matchesKeyword(entry.show.title[candidate], keyword)
    )
    if (!lang) {
      continue
    }
    animes.push({
      animeId: entry.animeId,
      bangumiId: String(entry.animeId),
      animeTitle: seasonTitle(entry, lang),
      type: 'tvseries',
      typeDescription: 'TV动画',
      imageUrl: `https://ddp-cdn.invalid/anime/${entry.animeId}.jpg`,
      startDate: `${entry.show.year}-01-01T00:00:00`,
      episodeCount: entry.episodes.length,
      rating: 0,
      isFavorited: false,
    })
  }
  for (const anime of ddpSearch.animes) {
    const served = anime.bangumiId === ddpBangumi.bangumi.bangumiId
    if (served && matchesKeyword(anime.animeTitle, keyword)) {
      animes.push(anime)
    }
  }
  return { ...ddpSearch, animes }
}

function bangumi(bangumiId: string) {
  if (bangumiId === ddpBangumi.bangumi.bangumiId) {
    return ddpBangumi
  }
  const entry = catalogSeasons.find(
    ({ animeId }) => String(animeId) === bangumiId
  )
  if (!entry) {
    return undefined
  }
  return {
    ...ddpBangumi,
    bangumi: {
      animeId: entry.animeId,
      bangumiId,
      animeTitle: seasonTitle(entry, 'zh'),
      type: 'tvseries',
      typeDescription: 'TV动画',
      imageUrl: `https://ddp-cdn.invalid/anime/${entry.animeId}.jpg`,
      episodes: entry.episodes.map((episode, index) => ({
        episodeId: entry.animeId * 1000 + index + 1,
        episodeTitle: `第${index + 1}话 ${episode.title.zh}`,
        episodeNumber: String(index + 1),
      })),
    },
  }
}

function comments(episodeId: number) {
  const entry = catalogSeasons.find(
    ({ animeId }) => animeId === Math.floor(episodeId / 1000)
  )
  const episode = episodeId % 1000
  const catalogEpisode = entry?.episodes[episode - 1]
  if (entry && !catalogEpisode) {
    return undefined
  }
  const label = entry
    ? `${entry.show.title.zh} S${entry.seasonNumber}E${episode}`
    : 'preview'
  const lines = entry
    ? episodeDanmaku(entry.show.id, entry.seasonNumber, episode)
    : []
  const seconds = catalogEpisode && episodeSeconds(catalogEpisode)
  const list = createPreviewComments(episodeId, label, lines, seconds).map(
    (comment, index) => ({ cid: index + 1, ...comment })
  )
  return { count: list.length, comments: list }
}

export function dandanplay(url: URL): Response | undefined {
  const path = url.pathname.split('/ddp/api/v2/')[1]
  if (path === undefined) {
    return undefined
  }
  if (path.startsWith('search/anime')) {
    return Response.json(search(url.searchParams.get('keyword') ?? ''))
  }
  if (path.startsWith('bangumi/')) {
    const body = bangumi(path.slice('bangumi/'.length))
    if (!body) {
      return Response.json({ success: false, errorCode: 404 }, { status: 404 })
    }
    return Response.json(body)
  }
  if (path.startsWith('comment/')) {
    const body = comments(Number(path.slice('comment/'.length)))
    if (!body) {
      return Response.json({ success: false, errorCode: 404 }, { status: 404 })
    }
    return Response.json(body)
  }
  return undefined
}
