import { z } from 'zod'
import { takeFinishedVideo } from '@/content/common/finishedVideo'
import { finishVideo, type SegmentTrack } from './segmentTrack'

const STORAGE_KEY = 'danmaku-anywhere-segment'

const zSegmentTrack = z.object({
  startSec: z.number(),
  finishedSec: z.number().nullable(),
  overlapSec: z.number(),
  addedVideos: z.number(),
  episodeKey: z.string().nullable(),
  danmakuSec: z.number(),
}) satisfies z.ZodType<SegmentTrack>

function isReload() {
  const [entry] = performance.getEntriesByType('navigation')
  return (entry as PerformanceNavigationTiming | undefined)?.type === 'reload'
}

/**
 * The page's own session storage lasts exactly as long as segment mode
 * should: this tab on this site, through reloads and page changes. Sandboxed
 * pages throw on any access to it.
 */
export function readSegmentTrack(): SegmentTrack | null {
  try {
    const finishedSec = takeFinishedVideo()
    const stored = sessionStorage.getItem(STORAGE_KEY)
    if (!stored) {
      return null
    }
    const track = zSegmentTrack.parse(JSON.parse(stored))
    // A reload plays the same video again, so its length must not be added.
    if (isReload()) {
      return { ...track, finishedSec: null }
    }
    return finishedSec === null ? track : finishVideo(track, finishedSec)
  } catch {
    return null
  }
}

export function writeSegmentTrack(track: SegmentTrack | null) {
  try {
    if (track) {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(track))
    } else {
      sessionStorage.removeItem(STORAGE_KEY)
    }
  } catch {
    // Without storage the mode lasts until the page goes away.
  }
}
