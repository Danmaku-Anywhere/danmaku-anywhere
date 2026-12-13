import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { installMockNetwork } from './mockNetwork'

/**
 * The preview's background answers its own requests: the source catalog lists
 * the bundled manifests and serves their files, DanDanPlay search returns the
 * fixture show, fixture covers get a placeholder image, and any other host
 * fails with a 503 rather than reaching the network.
 */

const BACKEND = 'https://api.preview.invalid'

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

  it('answers DanDanPlay search with the show the episode fixture belongs to', async () => {
    const response = await fetch(
      `${BACKEND}/ddp/api/v2/search/anime?keyword=anything`
    )

    const body = (await response.json()) as {
      animes: { animeTitle: string }[]
    }
    expect(body.animes.map(({ animeTitle }) => animeTitle)).toEqual([
      '葬送的芙莉莲',
    ])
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
