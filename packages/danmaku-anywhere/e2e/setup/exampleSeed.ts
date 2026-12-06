import type {
  CommentEntity,
  EpisodeInsert,
  SeasonInsert,
} from '@danmaku-anywhere/danmaku-model'

// The ids line up with e2e/fixtures/example/, so calls served by
// mockExampleSource resolve against this season.
export function makeExampleSeason(
  overrides: Partial<SeasonInsert> = {}
): SeasonInsert {
  return {
    providerIds: { showId: 'show-1' },
    manifestId: 'example',
    providerConfigId: 'example',
    indexedId: 'show-1',
    title: 'Starlight Harbor',
    type: 'Animation',
    imageUrl: 'https://images.example.invalid/show-1.jpg',
    episodeCount: 12,
    year: 2023,
    schemaVersion: 1,
    ...overrides,
  }
}

interface ExampleEpisodeOpts {
  episodeId?: string
  episodeNumber?: string
  comments?: CommentEntity[]
}

// The default id is the fixture's first episode, so a bookmark snapshot
// dedups it and leaves the fixture's second episode as the only unfetched
// stub.
export function makeExampleEpisode(
  seasonId: number,
  opts: ExampleEpisodeOpts = {}
): EpisodeInsert {
  const { episodeId = 'ep-1', episodeNumber = '1', comments = [] } = opts
  return {
    providerIds: { episodeId },
    indexedId: episodeId,
    title: `Ep${episodeNumber}`,
    episodeNumber,
    seasonId,
    comments,
    commentCount: comments.length,
    schemaVersion: 4,
    lastChecked: 0,
  }
}
