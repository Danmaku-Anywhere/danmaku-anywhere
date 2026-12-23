import type { VideoId } from './catalog'
import duskUrl from './media/dusk.webm?url'
import lanternsUrl from './media/lanterns.webm?url'
import seaUrl from './media/sea.webm?url'

export const videos: Record<VideoId, string> = {
  lanterns: lanternsUrl,
  dusk: duskUrl,
  sea: seaUrl,
}
