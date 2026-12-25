import { describe, expect, it, vi } from 'vitest'
import { isLatinTitle } from './ChineseTitleService'
import { looksChinese, resolveChineseTitle } from './resolveChineseTitle'

function tmdb(routes: Record<string, unknown>, status = 200) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = new URL(input instanceof Request ? input.url : input)
    const path = url.pathname.replace('/3', '')
    if (!(path in routes)) {
      return new Response('{}', { status: 404 })
    }
    return new Response(JSON.stringify(routes[path]), { status })
  })
}

function show(id: number, name: string, genreIds = [16]) {
  return { id, name, original_name: name, genre_ids: genreIds }
}

describe('resolveChineseTitle', () => {
  it('returns the zh-CN series name from the search', async () => {
    const fetchFn = tmdb({
      '/search/tv': { results: [show(1, '葬送的芙莉莲')] },
    })

    const result = await resolveChineseTitle('Frieren', 'token', fetchFn)

    expect(result).toEqual({
      success: true,
      data: { title: '葬送的芙莉莲', tmdbId: 1 },
    })
    const url = new URL(fetchFn.mock.calls[0][0] as URL)
    expect(url.searchParams.get('query')).toBe('Frieren')
    expect(url.searchParams.get('language')).toBe('zh-CN')
  })

  it('prefers an animated series over a live-action one', async () => {
    const fetchFn = tmdb({
      '/search/tv': {
        results: [show(1, '真人版', [18]), show(2, '动画版', [16, 10759])],
      },
    })

    const result = await resolveChineseTitle('Show', 'token', fetchFn)

    expect(result).toMatchObject({ data: { title: '动画版', tmdbId: 2 } })
  })

  it('falls back to the translations when the name is the Japanese original', async () => {
    const fetchFn = tmdb({
      '/search/tv': { results: [show(7, '葬送のフリーレン')] },
      '/tv/7/translations': {
        translations: [
          { iso_639_1: 'zh', iso_3166_1: 'TW', data: { name: '葬送的芙莉蓮' } },
          { iso_639_1: 'zh', iso_3166_1: 'CN', data: { name: '' } },
        ],
      },
    })

    const result = await resolveChineseTitle('Frieren', 'token', fetchFn)

    expect(result).toMatchObject({ data: { title: '葬送的芙莉蓮', tmdbId: 7 } })
  })

  it('returns no title when nothing is found', async () => {
    const fetchFn = tmdb({ '/search/tv': { results: [] } })

    const result = await resolveChineseTitle('Nothing', 'token', fetchFn)

    expect(result).toEqual({ success: true, data: null })
  })

  it('returns an error when TMDB rejects the request', async () => {
    const fetchFn = tmdb({ '/search/tv': {} }, 401)

    const result = await resolveChineseTitle('Show', 'bad', fetchFn)

    expect(result.success).toBe(false)
  })
})

describe('title scripts', () => {
  it('tells Chinese from Japanese', () => {
    expect(looksChinese('进击的巨人')).toBe(true)
    expect(looksChinese('進撃の巨人')).toBe(false)
    expect(looksChinese('Frieren')).toBe(false)
  })

  it('treats only Latin-letter titles as Latin', () => {
    expect(isLatinTitle('Frieren: Beyond Journey’s End')).toBe(true)
    expect(isLatinTitle('Re:Zero 2')).toBe(true)
    expect(isLatinTitle('进击的巨人')).toBe(false)
    expect(isLatinTitle('2024')).toBe(false)
  })
})
