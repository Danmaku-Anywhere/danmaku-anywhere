import { MediaParser } from '@danmaku-anywhere/media-title'
import { sortSelectors } from '@/content/controller/danmaku/integration/xPathPolicyOps/sortSelectors'
import type { ParsedMedia, RawMediaFields } from './TitleParser'

type SelectorList = RawMediaFields['policy']['title']['regex']

function field(value: string | undefined, regex: SelectorList) {
  if (!value) {
    return undefined
  }
  return { value, regex: sortSelectors(regex) }
}

export function parseMediaFields(
  fields: RawMediaFields
): { success: true; data: ParsedMedia } | { success: false; error: string } {
  const { policy } = fields
  try {
    const result = new MediaParser().parse({
      title: { value: fields.title, regex: sortSelectors(policy.title.regex) },
      season: field(fields.season, policy.season.regex),
      episode: field(fields.episode, policy.episode.regex),
      episodeTitle: field(fields.episodeTitle, policy.episodeTitle.regex),
    })
    return {
      success: true,
      data: {
        title: result.searchTitle,
        originalTitle: result.originalTitle,
        season: result.season,
        episode: result.episode,
        episodeTitle: result.episodeTitle,
        source: 'rules',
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
