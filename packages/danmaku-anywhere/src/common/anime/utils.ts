import type { Season, SeasonInsert } from '@danmaku-anywhere/danmaku-model'

export function isPersistedSeason(
  season: Season | SeasonInsert
): season is Season {
  return 'id' in season && season.id !== undefined
}
