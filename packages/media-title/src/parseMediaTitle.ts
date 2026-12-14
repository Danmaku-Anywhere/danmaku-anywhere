import { MediaParser } from './MediaParser.js'
import { readReleaseName } from './normalizeReleaseName.js'

export interface MediaTitle {
  title: string
  // As written, such as "S05", "Season 2" or "第二季"
  season?: string
  episode?: number
  year?: number
}

const parser = new MediaParser()

/**
 * Reads the show title, season, episode and release year out of one line of
 * text, either a page title or a release file name.
 */
export function parseMediaTitle(text: string): MediaTitle {
  const parsed = parser.parse({ title: { value: text, regex: [] } })
  return {
    title: parsed.searchTitle,
    season: parsed.season,
    episode: parsed.episode,
    year: readReleaseName(text)?.year,
  }
}
