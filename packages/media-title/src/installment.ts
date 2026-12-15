import { chineseToNumber } from './chineseToNumber.js'
import { CN_NUMERAL_CLASS } from './mediaRegexPatterns.js'

export type Installment = 'tv' | 'movie' | 'ova' | 'special'

export interface PartMatch {
  part: number
  index: number
  length: number
}

const PART_PATTERNS = [
  /(?:^|\s)(?<token>(?:Part|Cour)\s*(?<n>\d{1,2}))(?=$|\s|\W)/i,
  new RegExp(`(?<token>第\\s*(?<n>\\d{1,2}|${CN_NUMERAL_CLASS}+)\\s*部分)`),
]

const MOVIE = /(?:^|\s)(?:the\s+)?movie(?=$|\s|\W)|剧场版|劇場版/i
const OVA = /(?:^|\s|[[(【])(?:OVA|OAD)(?=$|\s|[\])】]|\d)/i

/** Finds "Part 2", "Cour 2" or "第2部分" in a title. */
export function partOfTitle(title: string): PartMatch | null {
  for (const regex of PART_PATTERNS) {
    const match = regex.exec(title)
    const token = match?.groups?.token
    const n = match?.groups?.n
    if (!match || token === undefined || n === undefined) {
      continue
    }
    const part = chineseToNumber(n)
    if (part !== null) {
      return {
        part,
        index: match.index + match[0].indexOf(token),
        length: token.length,
      }
    }
  }
  return null
}

/**
 * What kind of release a title names, when it says so: "Movie" or "剧场版",
 * "OVA", or a release file name with a year and no episode. Undefined when
 * the title gives no sign, which is not the same as a TV series.
 */
export function installmentOf(
  title: string,
  release?: { year?: number; episode?: number }
): Installment | undefined {
  if (MOVIE.test(title)) {
    return 'movie'
  }
  if (OVA.test(title)) {
    return 'ova'
  }
  if (release?.year !== undefined && release.episode === undefined) {
    return 'movie'
  }
  return undefined
}
