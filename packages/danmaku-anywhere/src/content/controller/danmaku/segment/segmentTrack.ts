import type { GenericEpisode } from '@danmaku-anywhere/danmaku-model'
import { isCustomEpisode } from '@/common/danmaku/utils'

// Danmaku rarely run right up to the last second of an episode, so a video
// this close to their span already holds all of it.
const WHOLE_EPISODE_RATIO = 0.8
// Anything shorter is taken for an ad.
const MIN_SEGMENT_SEC = 60

/**
 * How far a site that plays one episode as several videos has got through it.
 * It outlives an unmount, since automatic matching mounts the same episode
 * again for every new video.
 */
export interface SegmentTrack {
  /** When in the episode the current video starts. */
  startSec: number
  /** Length of the current video, once it has played to its end. */
  finishedSec: number | null
  episodeKey: string | null
  /** When the episode's last danmaku shows. */
  danmakuSec: number
}

export function createSegmentTrack(): SegmentTrack {
  return {
    startSec: 0,
    finishedSec: null,
    episodeKey: null,
    danmakuSec: 0,
  }
}

function keyOf(episodes: GenericEpisode[]) {
  return episodes
    .map((episode) => {
      const kind = isCustomEpisode(episode) ? 'custom' : 'episode'
      return `${kind}:${episode.id}`
    })
    .join()
}

function lastDanmakuSec(episodes: GenericEpisode[]) {
  let last = 0
  for (const episode of episodes) {
    for (const comment of episode.comments) {
      const time = Number.parseFloat(comment.p)
      if (time > last) {
        last = time
      }
    }
  }
  return last
}

function restart(track: SegmentTrack): SegmentTrack {
  return { ...track, startSec: 0, finishedSec: null }
}

/** Another episode starts over; the same one carries on where it was. */
export function followEpisodes(
  track: SegmentTrack,
  episodes: GenericEpisode[]
): SegmentTrack {
  const episodeKey = keyOf(episodes)
  const next = { ...track, episodeKey, danmakuSec: lastDanmakuSec(episodes) }
  return episodeKey === track.episodeKey ? next : restart(next)
}

function isWholeEpisode(track: SegmentTrack, durationSec: number) {
  return (
    track.danmakuSec > 0 &&
    durationSec >= track.danmakuSec * WHOLE_EPISODE_RATIO
  )
}

/** `null` takes back a finish, after the viewer seeks away from the end. */
export function finishVideo(
  track: SegmentTrack,
  durationSec: number | null
): SegmentTrack {
  const isSegment =
    durationSec !== null &&
    durationSec >= MIN_SEGMENT_SEC &&
    !isWholeEpisode(track, durationSec)
  return { ...track, finishedSec: isSegment ? durationSec : null }
}

export function loadVideo(
  track: SegmentTrack,
  durationSec: number
): SegmentTrack {
  if (isWholeEpisode(track, durationSec)) {
    return restart(track)
  }
  const { startSec, finishedSec } = track
  if (finishedSec === null) {
    return track
  }
  return { ...track, startSec: startSec + finishedSec, finishedSec: null }
}
