import type { Season } from '@danmaku-anywhere/danmaku-model'
import { toSimplified } from '@/common/utils/utils'
import type { MatchEpisodeInput } from './dto'
import { parseSeasonNumber, splitSeason } from './seasonRank'

// Marks that sites write differently for the same show. "!" and "?" stay,
// because some sequels differ from the first season only by them.
const LOOSE_MARKS =
  /[\s\-–—_~〜:;.,、。·・•/'"‘’“”()[\]{}<>《》〈〉「」『』【】☆★]+/g

const NOT_A_SERIES = /movie|ova|oad|special|musicvideo|电影|電影|剧场|劇場/i

type Wanted = Pick<MatchEpisodeInput, 'title' | 'seasonDecorator'> & {
  year?: number
}

type Candidate = Pick<Season, 'title' | 'alternativeTitles' | 'type' | 'year'>

function comparableTitle(title: string): string {
  return toSimplified(title.normalize('NFKC'))
    .toLowerCase()
    .replaceAll('×', 'x')
    .replace(LOOSE_MARKS, '')
}

// Undefined when the page names a season that is not a number, such as
// "Final Season": no result can be shown to be that one.
function wantedSeason({ title, seasonDecorator }: Wanted): number | undefined {
  const fromTitle = splitSeason(title).season
  if (seasonDecorator === undefined) {
    return fromTitle ?? 1
  }
  const fromPage = parseSeasonNumber(seasonDecorator)
  if (fromPage === null || (fromTitle !== null && fromTitle !== fromPage)) {
    return undefined
  }
  return fromPage
}

function titlesOf(candidate: Candidate): string[] {
  return [candidate.title, ...(candidate.alternativeTitles ?? [])]
}

function isSameShow(name: string, candidate: Candidate): boolean {
  return titlesOf(candidate).some(
    (title) => comparableTitle(splitSeason(title).name) === name
  )
}

function seasonOf(candidate: Candidate): number {
  for (const title of titlesOf(candidate)) {
    const { season } = splitSeason(title)
    if (season !== null) {
      return season
    }
  }
  return 1
}

function isOtherProduction({ year }: Wanted, candidate: Candidate): boolean {
  if (candidate.type && NOT_A_SERIES.test(candidate.type)) {
    return true
  }
  return (
    year !== undefined &&
    candidate.year !== undefined &&
    Math.abs(year - candidate.year) > 1
  )
}

export interface ConfidentMatch<T> {
  match?: T
  // Results for this show and season that need the user to decide.
  offer: T[]
}

/**
 * Finds the one result that is certainly the page's show and season: same
 * title, same season number, a series, and no second result that fits as well.
 * Nobody is asked about it, so anything less is only worth offering.
 */
export function findConfidentMatch<T extends Candidate>(
  wanted: Wanted,
  candidates: T[]
): ConfidentMatch<T> {
  const name = comparableTitle(splitSeason(wanted.title).name)
  if (name === '') {
    return { offer: [] }
  }
  const sameShow = candidates.filter((item) => isSameShow(name, item))
  const season = wantedSeason(wanted)
  if (season === undefined) {
    return { offer: sameShow }
  }
  const sameSeason = sameShow.filter((item) => seasonOf(item) === season)
  const matches = sameSeason.filter((item) => !isOtherProduction(wanted, item))
  if (matches.length === 1) {
    return { match: matches[0], offer: [] }
  }
  return { offer: sameSeason }
}
