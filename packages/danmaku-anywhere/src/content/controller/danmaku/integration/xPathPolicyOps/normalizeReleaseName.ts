const VIDEO_EXTENSION = /\.(?:mkv|mp4|m4v|avi|ts|m2ts|webm|mov|flv|wmv|rmvb)$/i
const LEADING_GROUP = /^\[[^\]]*\]\s*/
const BRACKETED_TITLE = /^\[([^\]]*)\]/
const BRACKETED_EPISODE = /[[【]\s*(\d{1,4})(?:v\d)?\s*[\]】]/g
const DASHED_EPISODE = /\s-\s+(\d{1,4})(?:v\d)?(?=\s|[[【(]|$)/
const TECH_TOKEN =
  /^(?:\d{3,4}[pi]|4k|blu-?ray|bd-?rip|br-?rip|remux|web-?dl|web-?rip|hdtv|dvd-?rip|[xh]26[45]|hevc|av1|\d{1,2}-?bit|hdr\d*)$/i
const YEAR = /^(?:19|20)\d{2}$/
const SEASON_EPISODE = /^S\d+E\d+/i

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

function dropTrailingYear(words: string[]): string[] {
  return words.filter((word, i) => {
    if (i === 0 || !YEAR.test(word)) {
      return true
    }
    const next = words[i + 1]
    return next !== undefined && !SEASON_EPISODE.test(next)
  })
}

/**
 * Turns a scene or fansub file name such as
 * "Slow.Horses.S05E02.1080p.WEB-DL.H.264-NTb.mkv" or
 * "[Group] Title - 05 [1080p].mp4" into plain text like "Slow Horses S05E02"
 * or "Title - E05" that the usual title rules can read. Returns null for text
 * that does not look like a file name.
 */
export function normalizeReleaseName(text: string): string | null {
  let name = text.trim()
  const hasExtension = VIDEO_EXTENSION.test(name)
  name = name.replace(VIDEO_EXTENSION, '')

  const hasGroup = LEADING_GROUP.test(name)
  name = name.replace(LEADING_GROUP, '')
  const hasTags = /[[【]/.test(name)

  const dotted = !/\s/.test(name) && /[._]/.test(name)
  const words = dotted ? splitDotted(name) : name.split(/\s+/)
  const techIndex = words.findIndex((word) => TECH_TOKEN.test(word))

  const isRelease =
    hasExtension || (hasGroup && hasTags) || (dotted && techIndex > 0)
  if (!isRelease) {
    return null
  }

  if (dotted) {
    const titleWords = techIndex === -1 ? words : words.slice(0, techIndex)
    return dropTrailingYear(titleWords).join(' ') || null
  }

  name = name
    .replace(BRACKETED_TITLE, '$1 ')
    .replace(BRACKETED_EPISODE, ' E$1 ')
    .replace(DASHED_EPISODE, ' - E$1 ')
  name = name.split(/[[【(]/)[0]

  const spacedWords = name.split(/\s+/).filter(Boolean)
  const spacedTechIndex = spacedWords.findIndex((word) => TECH_TOKEN.test(word))
  const titleWords =
    spacedTechIndex === -1 ? spacedWords : spacedWords.slice(0, spacedTechIndex)
  return dropTrailingYear(titleWords).join(' ') || null
}
