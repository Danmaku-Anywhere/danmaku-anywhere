const VIDEO_EXTENSION = /\.(?:mkv|mp4|m4v|avi|ts|m2ts|webm|mov|flv|wmv|rmvb)$/i
const LEADING_GROUP = /^\[[^\]]*\]\s*/
const BRACKETED_TITLE = /^\[([^\]]*)\]/
const BRACKETED_YEAR = /[[【(]\s*((?:19|20)\d{2})\s*[\]】)]/
const BRACKETED_EPISODE = /[[【]\s*(\d{1,4})(?:v\d)?\s*[\]】]/g
const DASHED_EPISODE = /\s-\s+(\d{1,4})(?:v\d)?(?=\s|[[【(]|$)/
const DOTTED_CODEC = /(^|[._])([hx])[._](26[45])(?=$|[._-])/gi
const CROSS_EPISODE = /^(\d{1,2})x(\d{1,3})$/i
const TECH_TOKEN =
  /^(?:\d{3,4}[pi]|4k|blu-?ray|bd-?rip|br-?rip|remux|web-?dl|web-?rip|hdtv|dvd-?rip|[xh]26[45]|hevc|av1|\d{1,2}-?bit|hdr\d*)$/i
const YEAR = /^(?:19|20)\d{2}$/
const SEASON_EPISODE = /^S\d+E\d+/i

export interface ReleaseName {
  // Plain text such as "Slow Horses S05E02" for the usual title rules to read
  text: string
  year?: number
}

function splitDotted(name: string): string[] {
  const words: string[] = []
  for (const part of name.split(/[._]+/)) {
    const last = words.at(-1)
    // Keeps dotted acronyms such as S.W.A.T. in one piece
    if (
      /^[A-Za-z]$/.test(part) &&
      last !== undefined &&
      /^(?:[A-Za-z]\.)+$/.test(last)
    ) {
      words[words.length - 1] = `${last}${part}.`
    } else if (/^[A-Za-z]$/.test(part)) {
      words.push(`${part}.`)
    } else {
      words.push(part)
    }
  }
  return words.map((word) => word.replace(/^([A-Za-z])\.$/, '$1'))
}

// A number past next year is part of the title, as in "Blade Runner 2049"
function isReleaseYear(word: string): boolean {
  return YEAR.test(word) && Number(word) <= new Date().getFullYear() + 1
}

function dropTrailingYear(words: string[]): { words: string[]; year?: number } {
  let year: number | undefined
  const kept = words.filter((word, i) => {
    if (i === 0 || !isReleaseYear(word)) {
      return true
    }
    const next = words[i + 1]
    if (next !== undefined && !SEASON_EPISODE.test(next)) {
      return true
    }
    year = Number(word)
    return false
  })
  return { words: kept, year }
}

function finish(words: string[], bracketYear?: number): ReleaseName | null {
  const normalized = words.map((word) =>
    word.replace(CROSS_EPISODE, (_, season, episode) => `S${season}E${episode}`)
  )
  if (normalized.length === 0 || SEASON_EPISODE.test(normalized[0])) {
    return null
  }
  const { words: titleWords, year } = dropTrailingYear(normalized)
  const text = titleWords.join(' ')
  if (!text) {
    return null
  }
  return { text, year: year ?? bracketYear }
}

/**
 * Reads a scene or fansub file name such as
 * "Slow.Horses.S05E02.1080p.WEB-DL.H.264-NTb.mkv" or
 * "[Group] Title - 05 [1080p].mp4" into plain text like "Slow Horses S05E02"
 * or "Title - E05" that the usual title rules can read, plus the release year
 * when there is one. Returns null for text that does not look like a file
 * name, or a file name with no title before its episode.
 */
export function readReleaseName(text: string): ReleaseName | null {
  let name = text.trim()
  const hasExtension = VIDEO_EXTENSION.test(name)
  name = name.replace(VIDEO_EXTENSION, '')

  const hasGroup = LEADING_GROUP.test(name)
  name = name.replace(LEADING_GROUP, '')
  const hasTags = /[[【]/.test(name)

  const dotted = !/\s/.test(name) && /[._]/.test(name)
  if (dotted) {
    name = name.replace(DOTTED_CODEC, '$1$2$3')
  }
  const words = dotted ? splitDotted(name) : name.split(/\s+/)
  const techIndex = words.findIndex((word) => TECH_TOKEN.test(word))

  const isRelease =
    hasExtension || (hasGroup && hasTags) || (dotted && techIndex > 0)
  if (!isRelease) {
    return null
  }

  if (dotted) {
    return finish(techIndex === -1 ? words : words.slice(0, techIndex))
  }

  const bracketYear = BRACKETED_YEAR.exec(name)?.[1]
  name = name
    .replace(BRACKETED_TITLE, '$1 ')
    .replace(BRACKETED_YEAR, ' ')
    .replace(BRACKETED_EPISODE, ' E$1 ')
    .replace(DASHED_EPISODE, ' - E$1 ')
  name = name.split(/[[【(]/)[0]

  const spacedWords = name.split(/\s+/).filter(Boolean)
  const spacedTechIndex = spacedWords.findIndex((word) => TECH_TOKEN.test(word))
  return finish(
    spacedTechIndex === -1
      ? spacedWords
      : spacedWords.slice(0, spacedTechIndex),
    bracketYear ? Number(bracketYear) : undefined
  )
}

export function normalizeReleaseName(text: string): string | null {
  return readReleaseName(text)?.text ?? null
}
