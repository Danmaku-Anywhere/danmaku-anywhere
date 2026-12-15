import duskUrl from './media/dusk.webm?url'
import lanternsUrl from './media/lanterns.webm?url'
import seaUrl from './media/sea.webm?url'

export interface PreviewVideo {
  id: string
  label: string
  url: string
}

export const PREVIEW_VIDEOS: PreviewVideo[] = [
  { id: 'lanterns', label: 'Lanterns', url: lanternsUrl },
  { id: 'dusk', label: 'Dusk', url: duskUrl },
  { id: 'sea', label: 'Sea', url: seaUrl },
]

export function findPreviewVideo(id: string | null): PreviewVideo {
  return PREVIEW_VIDEOS.find((video) => video.id === id) ?? PREVIEW_VIDEOS[0]
}
