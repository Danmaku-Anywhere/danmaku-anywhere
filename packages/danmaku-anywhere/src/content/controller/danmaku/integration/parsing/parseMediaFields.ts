import {
  MediaParser,
  type MediaParserInput,
  parseSeasonField,
  readReleaseName,
} from '@danmaku-anywhere/media-title'
import { sortSelectors } from '@/content/controller/danmaku/integration/xPathPolicyOps/sortSelectors'
import type { ParsedMedia, RawMediaFields } from './TitleParser'

type SelectorList = RawMediaFields['policy']['title']['regex']

function field(value: string | undefined, regex: SelectorList) {
  if (!value) {
    return undefined
  }
  return { value, regex: sortSelectors(regex) }
}

type ParsedFields = Omit<ParsedMedia, 'source' | 'raw'>

/** Reads the season, episode and year out of the text a parser found. */
export function readMediaText(input: MediaParserInput): ParsedFields {
  const result = new MediaParser().parse(input)
  return {
    title: result.searchTitle,
    originalTitle: result.originalTitle,
    season:
      result.season === undefined
        ? undefined
        : (parseSeasonField(result.season) ?? undefined),
    seasonText: result.season,
    episode: result.episode,
    episodeTitle: result.episodeTitle,
    year: readReleaseName(input.title.value)?.year,
  }
}

export function parseMediaFields(
  fields: RawMediaFields
): { success: true; data: ParsedMedia } | { success: false; error: string } {
  const { policy } = fields
  try {
    const parsed = readMediaText({
      title: { value: fields.title, regex: sortSelectors(policy.title.regex) },
      season: field(fields.season, policy.season.regex),
      episode: field(fields.episode, policy.episode.regex),
      episodeTitle: field(fields.episodeTitle, policy.episodeTitle.regex),
    })
    return {
      success: true,
      data: {
        ...parsed,
        source: 'rules',
        raw: {
          title: fields.title,
          season: fields.season,
          episode: fields.episode,
        },
      },
    }
  } catch (e) {
    return {
      success: false,
      error:
        e instanceof Error
          ? e.message
          : 'An unknown error occurred during media info extraction.',
    }
  }
}
