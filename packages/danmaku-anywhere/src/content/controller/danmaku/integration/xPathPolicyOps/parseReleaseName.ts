export interface ReleaseName {
  title: string
  season?: number
  episode?: number
}

const VIDEO_EXTENSION = /\.(?:mkv|mp4|m4v|avi|ts|m2ts|webm|mov|flv|wmv|rmvb)$/i

const LEADING_GROUP = /^\s*\[[^\]]*\]/
const LEADING_TAG = /^\s*【[^】]*】/

const TECH_TOKEN = new RegExp(
  `^(?:${[
    '\\d{3,4}[pi]',
    '4k',
    'blu-?ray',
    'bd-?rip',
    'br-?rip',
    'bd-?remux',
    'remux',
    'web-?dl',
    'web-?rip',
    'hdtv',
    'hdrip',
    'dvd-?rip',
    'x26[45]',
    'h26[45]',
    'hevc',
    'av1',
    'xvid',
    'divx',
    '\\d{1,2}-?bit',
    'hi10p?',
    'hdr(?:10\\+?)?',
    'aac(?:\\d\\.\\d)?',
    'ac3',
    'e?ac-?3',
    'dts(?:-hd)?',
    'ddp?\\d?(?:\\.\\d)?',
    'truehd',
    'flac',
    'amzn',
    'atvp',
    'dsnp',
    'hmax',
  ].join('|')})$`,
  'i'
)

const YEAR = /^(?:19|20)\d{2}$/
const SEASON_EPISODE = /^S(\d{1,2})E(\d{1,4})(?:-?E\d{1,4})*$/i
const SEASON_ONLY = /^S(\d{1,2})$/i
const CROSS_EPISODE = /^(\d{1,2})x(\d{1,3})$/i
const EPISODE_ONLY = /^EP?(\d{1,4})$/i
const CHINESE_EPISODE = /^第(\d{1,4})[集话話]$/
const CHINESE_SEASON = /^第(\d{1,2})季$/
const BARE_EPISODE = /^(\d{1,4})(?:v\d)?$/i

interface Token {
  text: string
  bracketed: boolean
}

function tokenize(name: string, dotSeparated: boolean): Token[] {
  let spaced = name.replace(/[[【(]/g, ' $&').replace(/[\]】)]/g, '$& ')
  if (dotSeparated) {
    spaced = spaced.replace(/[._]/g, ' ')
  }
  return spaced
    .split(/\s+/)
    .filter(Boolean)
    .map((raw) => {
      const text = raw.replace(/^[[【(]+|[\]】)]+$/g, '')
      return { text, bracketed: /^[[【(].*[\]】)]$/.test(raw) }
    })
    .filter((token) => token.text.length > 0)
}

interface Marker {
  season?: number
  episode?: number
  // A year or a season also turns up in ordinary page titles, so only a
  // tech tag is enough on its own to call spaced text a release name.
  isTech?: boolean
}

function readMarker(tokens: Token[], index: number): Marker | null {
  const { text, bracketed } = tokens[index]

  if (index > 0 && YEAR.test(text)) {
    return {}
  }

  const seasonEpisode = SEASON_EPISODE.exec(text) ?? CROSS_EPISODE.exec(text)
  if (seasonEpisode) {
    return {
      season: Number(seasonEpisode[1]),
      episode: Number(seasonEpisode[2]),
    }
  }

  const season = SEASON_ONLY.exec(text) ?? CHINESE_SEASON.exec(text)
  if (season) {
    return { season: Number(season[1]) }
  }

  const episode = EPISODE_ONLY.exec(text) ?? CHINESE_EPISODE.exec(text)
  if (episode) {
    return { episode: Number(episode[1]) }
  }

  const bareEpisode = BARE_EPISODE.exec(text)
  if (bareEpisode && (bracketed || tokens[index - 1]?.text === '-')) {
    return { episode: Number(bareEpisode[1]) }
  }

  if (TECH_TOKEN.test(text)) {
    return { isTech: true }
  }

  return null
}

/**
 * Reads a scene or fansub release name such as
 * "Slow.Horses.S05E02.1080p.WEB-DL.H.264-NTb.mkv" or
 * "[Group] Title - 05 [1080p].mp4". Returns null for text that does not look
 * like a release name, so ordinary page titles are left to the other rules.
 */
export function parseReleaseName(text: string): ReleaseName | null {
  const hasExtension = VIDEO_EXTENSION.test(text.trim())
  let name = text.trim().replace(VIDEO_EXTENSION, '')

  // Chinese sites put 【】 tags in front of ordinary page titles, so only a
  // square-bracketed group counts as a sign of a release name.
  const hasGroup = LEADING_GROUP.test(name)
  name = name.replace(LEADING_GROUP, '').replace(LEADING_TAG, '').trim()

  const dotSeparated = !/\s/.test(name) && /[._]/.test(name)
  const tokens = tokenize(name, dotSeparated)

  let cut = -1
  let hasTech = false
  let season: number | undefined
  let episode: number | undefined

  for (let i = 0; i < tokens.length; i++) {
    const marker = readMarker(tokens, i)
    if (!marker) {
      continue
    }
    if (cut === -1) {
      cut = i
    }
    if (marker.isTech) {
      hasTech = true
    }
    if (season === undefined) {
      season = marker.season
    }
    if (episode === undefined) {
      episode = marker.episode
    }
  }

  const looksLikeRelease =
    hasTech || (cut !== -1 && (hasGroup || dotSeparated || hasExtension))
  if (!looksLikeRelease || cut === 0) {
    return null
  }

  // "Blade.Runner.2049.2017" ends its title at the last of the run of years
  while (
    cut !== -1 &&
    YEAR.test(tokens[cut].text) &&
    YEAR.test(tokens[cut + 1]?.text ?? '')
  ) {
    cut++
  }

  const titleTokens = cut === -1 ? tokens : tokens.slice(0, cut)
  const title = titleTokens
    .map((token) => token.text)
    .join(' ')
    .split(' / ')[0]
    .replace(/[\s\-–:|·]+$/, '')
    .trim()

  if (!title) {
    return null
  }

  return { title, season, episode }
}
