const TMDB_BASE = 'https://api.themoviedb.org/3'
const ANIMATION_GENRE = 16
const CHINESE_REGIONS = ['CN', 'SG', 'TW', 'HK']

interface TvSearchResult {
  id: number
  name: string
  original_name: string
  genre_ids: number[]
}

interface Translation {
  iso_3166_1: string
  iso_639_1: string
  data: { name?: string }
}

export type ResolveChineseTitleResult =
  | { success: true; data: { title: string; tmdbId: number } | null }
  | { success: false; error: Error }

const HAN = /\p{Script=Han}/u
const KANA = /[\p{Script=Hiragana}\p{Script=Katakana}]/u

// TMDB falls back to the original name when a show has no zh-CN
// translation, and a Japanese original like "葬送のフリーレン" has Han
// characters too, so kana rules a name out.
export function looksChinese(name: string) {
  return HAN.test(name) && !KANA.test(name)
}

function pickSeries(results: TvSearchResult[]) {
  const animated = results.find((result) =>
    result.genre_ids.includes(ANIMATION_GENRE)
  )
  return animated ?? results.at(0)
}

function pickTranslation(translations: Translation[]) {
  for (const region of CHINESE_REGIONS) {
    const name = translations.find(
      (translation) =>
        translation.iso_639_1 === 'zh' && translation.iso_3166_1 === region
    )?.data.name
    if (name && looksChinese(name)) {
      return name
    }
  }
  return null
}

export async function resolveChineseTitle(
  title: string,
  token: string,
  fetchFn: typeof fetch = fetch
): Promise<ResolveChineseTitleResult> {
  async function get<T>(path: string, params: Record<string, string> = {}) {
    const url = new URL(`${TMDB_BASE}${path}`)
    for (const [key, value] of Object.entries(params)) {
      url.searchParams.set(key, value)
    }
    const res = await fetchFn(url, {
      headers: { Authorization: `Bearer ${token}`, accept: 'application/json' },
    })
    if (!res.ok) {
      throw new Error(`TMDB ${path} returned ${res.status}`)
    }
    return (await res.json()) as T
  }

  try {
    const search = await get<{ results: TvSearchResult[] }>('/search/tv', {
      query: title,
      language: 'zh-CN',
      include_adult: 'false',
    })
    const series = pickSeries(search.results)
    if (!series) {
      return { success: true, data: null }
    }

    if (looksChinese(series.name)) {
      return { success: true, data: { title: series.name, tmdbId: series.id } }
    }

    const { translations } = await get<{ translations: Translation[] }>(
      `/tv/${series.id}/translations`
    )
    const translated = pickTranslation(translations)
    if (!translated) {
      return { success: true, data: null }
    }
    return { success: true, data: { title: translated, tmdbId: series.id } }
  } catch (e) {
    return {
      success: false,
      error: e instanceof Error ? e : new Error(String(e)),
    }
  }
}
