import { chineseToNumber } from './chineseToNumber.js'
import { CN_NUMERAL_CLASS } from './mediaRegexPatterns.js'

export type Season =
  | { kind: 'number'; n: number }
  | { kind: 'named'; label: string }

export interface SeasonMatch {
  season: Season
  // Where the season token sits in the text, so a caller can cut it out
  index: number
  length: number
}

const ORDINAL_WORDS: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  sixth: 6,
  seventh: 7,
  eighth: 8,
  ninth: 9,
  tenth: 10,
}

// Single-letter numerals (V, X) are left out: they are far more often a
// word in a title than a season.
const ROMAN_NUMERALS: Record<string, number> = {
  II: 2,
  III: 3,
  IV: 4,
  VI: 6,
  VII: 7,
  VIII: 8,
  IX: 9,
  Ⅱ: 2,
  Ⅲ: 3,
  Ⅳ: 4,
  Ⅴ: 5,
  Ⅵ: 6,
  Ⅶ: 7,
  Ⅷ: 8,
  Ⅸ: 9,
  Ⅹ: 10,
}

interface SeasonPattern {
  // The season token is the `token` group; the number is the `n` group
  regex: RegExp
  toNumber: (captured: string) => number | null
}

function decimal(captured: string): number | null {
  const value = Number.parseInt(captured, 10)
  return Number.isNaN(value) ? null : value
}

const TITLE_PATTERNS: SeasonPattern[] = [
  {
    regex: /(?:^|\s|[[(【])(?<token>S(?<n>\d{1,2}))(?=$|\s|[\])】]|E\d)/i,
    toNumber: decimal,
  },
  {
    regex: /(?:^|\s)(?<token>Season\s*(?<n>\d{1,2}))(?=$|\s|\W)/i,
    toNumber: decimal,
  },
  {
    regex:
      /(?:^|\s)(?<token>(?<n>\d{1,2})(?:st|nd|rd|th)\s+Season)(?=$|\s|\W)/i,
    toNumber: decimal,
  },
  {
    regex:
      /(?:^|\s)(?<token>(?<n>first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+Season)(?=$|\s|\W)/i,
    toNumber: (word) => ORDINAL_WORDS[word.toLowerCase()] ?? null,
  },
  {
    regex: new RegExp(
      `(?<token>第\\s*(?<n>\\d{1,2}|${CN_NUMERAL_CLASS}+)\\s*[季期])`
    ),
    toNumber: chineseToNumber,
  },
  {
    regex:
      /(?:^|\s)(?<token>(?<n>II|III|IV|VI|VII|VIII|IX|[ⅡⅢⅣⅤⅥⅦⅧⅨⅩ]))(?=$|\s|[:：])/,
    toNumber: (numeral) => ROMAN_NUMERALS[numeral] ?? null,
  },
]

const BARE_NUMBER = new RegExp(`^(?:\\d{1,2}|${CN_NUMERAL_CLASS}+)$`)

/**
 * Finds a season written inside a full title, such as "Show S2",
 * "Show 2nd Season" or "Show 第二季". A bare number is never a season here,
 * so titles like "86" and "24" keep their number.
 */
export function seasonOfTitle(title: string): SeasonMatch | null {
  for (const { regex, toNumber } of TITLE_PATTERNS) {
    const match = regex.exec(title)
    const token = match?.groups?.token
    const n = match?.groups?.n
    if (!match || token === undefined || n === undefined) {
      continue
    }
    const value = toNumber(n)
    if (value !== null) {
      return {
        season: { kind: 'number', n: value },
        index: match.index + match[0].indexOf(token),
        length: token.length,
      }
    }
  }
  return null
}

// Spellings that only make sense when the field holds nothing but the season
const FIELD_PATTERNS: SeasonPattern[] = [
  {
    regex: new RegExp(`^(?<n>\\d{1,2}|${CN_NUMERAL_CLASS}+)\\s*[季期]$`),
    toNumber: chineseToNumber,
  },
  {
    regex: /^シーズン\s*(?<n>\d{1,2})$/,
    toNumber: decimal,
  },
]

function fieldNumber(text: string): number | null {
  if (BARE_NUMBER.test(text)) {
    return chineseToNumber(text)
  }
  for (const { regex, toNumber } of FIELD_PATTERNS) {
    const n = regex.exec(text)?.groups?.n
    if (n !== undefined) {
      return toNumber(n)
    }
  }
  return null
}

/**
 * Reads a field that holds only the season, such as "S2", "Season 2",
 * "第二季" or a bare "2". Any other text, such as "Thousand-Year Blood War",
 * is a named season: an unknown spelling of a number then gets its own key
 * instead of being merged with another season.
 */
export function parseSeasonField(text: string): Season | null {
  const trimmed = text.normalize('NFKC').trim()
  if (!trimmed) {
    return null
  }
  const value = fieldNumber(trimmed)
  if (value !== null) {
    return { kind: 'number', n: value }
  }
  const inTitle = seasonOfTitle(trimmed)
  if (inTitle) {
    return inTitle.season
  }
  return { kind: 'named', label: trimmed }
}
