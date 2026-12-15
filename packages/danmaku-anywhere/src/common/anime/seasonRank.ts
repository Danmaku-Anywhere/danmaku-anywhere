import { parseSeasonField, seasonOfTitle } from '@danmaku-anywhere/media-title'

/**
 * Reads a season number out of a season decorator such as "S2",
 * "Season 2", "2nd Season", "第二季" or a bare "2". Null when the text
 * carries no numbered season.
 */
export function parseSeasonNumber(text: string): number | null {
  const season = parseSeasonField(text)
  if (season?.kind !== 'number') {
    return null
  }
  return season.n
}

interface TitledSeason {
  title: string
  alternativeTitles?: string[]
}

export interface SeasonRanking<T> {
  matches: T[]
  others: T[]
}

/** The season a result's titles name, or null when none names one. */
export function namedSeasonOf(season: TitledSeason): number | null {
  for (const title of [season.title, ...(season.alternativeTitles ?? [])]) {
    const match = seasonOfTitle(title)
    if (match?.season.kind === 'number') {
      return match.season.n
    }
  }
  return null
}

/** The season a result is on, read from its titles; 1 when none names one. */
export function seasonNumberOf(season: TitledSeason): number {
  return namedSeasonOf(season) ?? 1
}

/**
 * Splits search results into the ones on the wanted season and the rest,
 * both in their original order. A result whose titles name no season is
 * taken to be the first season.
 */
export function rankBySeason<T extends TitledSeason>(
  seasons: T[],
  wanted: number
): SeasonRanking<T> {
  const matches: T[] = []
  const others: T[] = []
  for (const season of seasons) {
    if (seasonNumberOf(season) === wanted) {
      matches.push(season)
    } else {
      others.push(season)
    }
  }
  return { matches, others }
}

const NON_TV_TYPES = ['movie', 'ova', 'tvspecial', 'musicvideo']

interface Candidate {
  type?: string
  episodeCount?: number
}

function keepUnlessEmpty<T>(candidates: T[], keep: (candidate: T) => boolean) {
  const kept = candidates.filter(keep)
  return kept.length > 0 ? kept : candidates
}

/**
 * Each rule only drops candidates while at least one remains. The episode
 * count goes first: a long OVA can be the only result that fits the page's
 * episode. An episode count of 0 means the provider does not know it yet, and
 * some manifests emit no type.
 */
export function narrowCandidates<T extends Candidate>(
  candidates: T[],
  episodeNumber?: number
): T[] {
  const fitting = keepUnlessEmpty(
    candidates,
    (candidate) =>
      episodeNumber === undefined ||
      !candidate.episodeCount ||
      candidate.episodeCount >= episodeNumber
  )
  return keepUnlessEmpty(
    fitting,
    (candidate) =>
      candidate.type === undefined ||
      !NON_TV_TYPES.includes(candidate.type.toLowerCase())
  )
}
