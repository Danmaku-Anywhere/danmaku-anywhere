import { episodeDanmaku } from '@danmaku-anywhere/mock-site/danmaku'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installMockNetwork } from './mockNetwork'
import { catalogSeasons } from './previewDandanplay'

/**
 * The preview's background answers its own requests: the source catalog lists
 * the bundled manifests and serves their files, DanDanPlay answers from the
 * mock site's catalog and the fixture show, fixture covers get a placeholder
 * image, and any other host fails with a 503 rather than reaching the
 * network.
 */

const BACKEND = 'https://api.preview.invalid'

interface SearchBody {
  animes: { animeTitle: string; bangumiId: string }[]
}

async function ddp(path: string) {
  return (await fetch(`${BACKEND}/ddp/api/v2/${path}`)).json()
}

function titlesOf(body: SearchBody) {
  return body.animes.map(({ animeTitle }) => animeTitle)
}

describe('installMockNetwork', () => {
  const realFetch = globalThis.fetch

  beforeEach(() => {
    installMockNetwork(BACKEND)
  })

  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('serves the bundled catalog and its manifest files', async () => {
    const index = (await (await fetch(`${BACKEND}/manifest`)).json()) as {
      manifests: { id: string; file: string }[]
    }
    const dandanplay = index.manifests.find(({ id }) => id === 'dandanplay')

    expect(dandanplay).toBeDefined()
    const file = await fetch(
      `${BACKEND}/manifest/file?file=${encodeURIComponent(dandanplay?.file ?? '')}`
    )
    expect(file.status).toBe(200)
    await expect(file.json()).resolves.toMatchObject({ id: 'dandanplay' })
  })

  it('finds a catalog show by its Chinese or English title, one result per season', async () => {
    const zh = await ddp('search/anime?keyword=葬送的甲方')
    const en = await ddp('search/anime?keyword=freelancer beyond deadline')

    expect(titlesOf(zh)).toEqual(['葬送的甲方', '葬送的甲方 第2季'])
    expect(titlesOf(en)).toEqual([
      'Freelancer Beyond Deadline',
      'Freelancer Beyond Deadline Season 2',
    ])
  })

  it('finds nothing for an empty keyword', async () => {
    expect(titlesOf(await ddp('search/anime?keyword=%20'))).toEqual([])
  })

  it('gives every catalog season its own DanDanPlay id', () => {
    const ids = catalogSeasons.map(({ animeId }) => animeId)

    expect(new Set(ids).size).toBe(ids.length)
  })

  it('still finds the fixture show, and nothing for an unknown title', async () => {
    expect(titlesOf(await ddp('search/anime?keyword=葬送的芙莉莲'))).toEqual([
      '葬送的芙莉莲',
    ])
    expect(titlesOf(await ddp('search/anime?keyword=nothing like it'))).toEqual(
      []
    )
  })

  it('lists the episodes of the searched season and comments that name the episode', async () => {
    const [, season2] = (await ddp('search/anime?keyword=葬送的甲方')).animes
    const { bangumi } = (await ddp(`bangumi/${season2.bangumiId}`)) as {
      bangumi: { episodes: { episodeId: number; episodeNumber: string }[] }
    }
    const third = bangumi.episodes[2]
    const { comments } = (await ddp(`comment/${third.episodeId}`)) as {
      comments: { m: string }[]
    }

    expect(bangumi.episodes.map(({ episodeNumber }) => episodeNumber)).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
    ])
    const texts = comments.map(({ m }) => m)
    expect(texts).toContain('葬送的甲方 S2E3 0s')
    const lines = episodeDanmaku('freelancer', 2, 3).map(({ text }) => text)
    expect(lines).not.toEqual([])
    expect(texts).toEqual(expect.arrayContaining(lines))
  })

  it('answers 404 for an episode the season does not have', async () => {
    const [{ animeId }] = catalogSeasons
    const response = await fetch(
      `${BACKEND}/ddp/api/v2/comment/${animeId * 1000 + 99}`
    )

    expect(response.status).toBe(404)
  })

  it('serves a placeholder for fixture covers', async () => {
    const response = await fetch('https://ddp-cdn.invalid/anime/18398.jpg')

    expect(response.headers.get('Content-Type')).toBe('image/svg+xml')
  })

  it('fails requests to any other host', async () => {
    const response = await fetch('https://pbaccess.video.qq.com/search')

    expect(response.status).toBe(503)
  })
})
