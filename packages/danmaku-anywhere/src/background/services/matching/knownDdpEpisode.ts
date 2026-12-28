import {
  DanmakuSourceType,
  type EpisodeMeta,
  PROVIDER_TO_BUILTIN_ID,
  type Season,
  type WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { findConfidentMatch } from '@/common/anime/confidentMatch'
import { PROXY_DDP_BASE_URL } from '@/common/options/providerConfig/constant'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'

// Another server that speaks the same API numbers its episodes its own way.
export function usesDdpEpisodeIds({
  manifestId,
  configValues,
}: ProviderConfig): boolean {
  return (
    manifestId === PROVIDER_TO_BUILTIN_ID[DanmakuSourceType.DanDanPlay] &&
    configValues.baseUrl === PROXY_DDP_BASE_URL
  )
}

/**
 * The id of the DanDanPlay episode found for this video, given the season whose
 * comments are used instead. The first source is matched more loosely than a
 * fallback, so both have to be the same show and season.
 */
export function knownDdpEpisodeId(
  found: WithSeason<EpisodeMeta> | undefined,
  season: Season
): number | undefined {
  const id = found?.providerIds.episodeId
  if (!found || typeof id !== 'number' || !Number.isSafeInteger(id)) {
    return undefined
  }
  const { title, year } = found.season
  return findConfidentMatch({ title, year }, [season]).match ? id : undefined
}
