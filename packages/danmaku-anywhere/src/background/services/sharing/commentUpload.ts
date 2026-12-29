import type {
  CommentEntity,
  Episode,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'

// The sites the collection endpoint accepts, by manifest id.
const SHARED_SITES = [
  'aiyifan',
  'bahamut',
  'hanjutv',
  'iqiyi',
  'maiduidui',
  'mango',
  'migu',
  'renren',
  'sohu',
  'tencent',
  'youku',
]

const MAX_COMMENTS = 30_000
const MAX_COMMENT_LENGTH = 500
const MAX_BODY_BYTES = 2 * 1024 * 1024

export function isSharedSite(manifestId: string): boolean {
  return SHARED_SITES.includes(manifestId)
}

interface UploadedComment {
  p: string
  m: string
}

// Everything after the color, the commenter's id included, is left out.
function toUploadedComment({ p, m }: CommentEntity): UploadedComment | null {
  const placement = /^\d+(?:\.\d+)?,[1-6],\d+(?=,|$)/.exec(p)
  const text = m.trim().slice(0, MAX_COMMENT_LENGTH)
  return placement && text ? { p: placement[0], m: text } : null
}

/** Picks `count` items spread evenly over the list. */
function thin<T>(items: T[], count: number): T[] {
  if (items.length <= count) {
    return items
  }
  const step = items.length / count
  return Array.from({ length: count }, (_, i) => items[Math.floor(i * step)])
}

/**
 * The request body for one episode, or null when it has no comment to share.
 * An episode over the endpoint's limits is thinned evenly, so what is left
 * still covers its whole length.
 */
export function buildCommentUpload(
  episode: WithSeason<Episode>,
  ddpEpisodeId?: number
): string | null {
  const { season } = episode
  let comments = thin(
    episode.comments
      .map(toUploadedComment)
      .filter((comment) => comment !== null),
    MAX_COMMENTS
  )

  while (comments.length > 0) {
    const body = JSON.stringify({
      v: 1,
      site: season.manifestId,
      episodeId: episode.indexedId,
      show: { title: season.title, year: season.year },
      episode: { number: episode.episodeNumber, title: episode.title },
      ddpEpisodeId,
      comments,
    })
    const bytes = new TextEncoder().encode(body).length
    if (bytes <= MAX_BODY_BYTES) {
      return body
    }
    const fitting = comments.length * (MAX_BODY_BYTES / bytes) * 0.98
    comments = thin(comments, Math.floor(fitting))
  }
  return null
}
