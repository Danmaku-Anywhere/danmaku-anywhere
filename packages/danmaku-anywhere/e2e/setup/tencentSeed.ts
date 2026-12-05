import type {
  CommentEntity,
  EpisodeInsert,
  SeasonInsert,
} from '@danmaku-anywhere/danmaku-model'

// Canonical Tencent season for mount-tree specs. providerIds/indexedId line up
// with e2e/fixtures/tencent-search.json and tencent-episodes.json so upstream
// calls mocked with those fixtures resolve against this season.
export function makeTencentSeason(
  overrides: Partial<SeasonInsert> = {}
): SeasonInsert {
  return {
    providerIds: { cid: 'mzc00200qkxg2td' },
    manifestId: 'tencent',
    providerConfigId: 'tencent',
    indexedId: 'mzc00200qkxg2td',
    title: '葬送的芙莉莲',
    type: '动漫',
    imageUrl: 'https://tencent-cdn.invalid/vcover/frieren.jpg',
    episodeCount: 28,
    year: 2023,
    schemaVersion: 1,
    ...overrides,
  }
}

interface TencentEpisodeOpts {
  vid?: string
  episodeNumber?: string
  comments?: CommentEntity[]
}

// The default vid matches the episodes fixture's first episode, so a bookmark
// snapshot dedups it and leaves the fixture's second episode as the only
// unfetched stub.
export function makeTencentEpisode(
  seasonId: number,
  opts: TencentEpisodeOpts = {}
): EpisodeInsert {
  const { vid = 'vid_1', episodeNumber = '1', comments = [] } = opts
  return {
    providerIds: { vid, cid: 'mzc00200qkxg2td' },
    indexedId: vid,
    title: `Ep${episodeNumber}`,
    episodeNumber,
    seasonId,
    comments,
    commentCount: comments.length,
    schemaVersion: 4,
    lastChecked: 0,
  }
}
