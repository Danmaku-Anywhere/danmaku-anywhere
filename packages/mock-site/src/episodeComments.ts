import type { Lang } from './catalog'
import comments from './comments.json'

export interface EpisodeComment {
  name: string
  text: string
  likes: number
  time: string
}

type CommentsByLang = Record<Lang, EpisodeComment[]>

const byEpisode = new Map<string, CommentsByLang>(Object.entries(comments))

export function episodeComments(
  showId: string,
  season: number,
  episode: number,
  lang: Lang
): EpisodeComment[] {
  return byEpisode.get(`${showId}/${season}/${episode}`)?.[lang] ?? []
}
