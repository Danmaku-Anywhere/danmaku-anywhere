import { useEffect, useState } from 'react'
import type { VideoId } from './catalog'
import { videos } from './videos'

const downloads = new Map<VideoId, Promise<string>>()

async function download(id: VideoId) {
  const response = await fetch(videos[id])
  return URL.createObjectURL(await response.blob())
}

function clipUrl(id: VideoId) {
  const started = downloads.get(id)
  if (started) {
    return started
  }
  const url = download(id)
  downloads.set(id, url)
  return url
}

// Cloudflare serves the clips without range support, and Chromium can restart
// such a video when it seeks. A clip held in memory always seeks.
export function useClipUrl(id: VideoId) {
  const [clip, setClip] = useState<{ id: VideoId; url: string }>()

  useEffect(() => {
    let current = true
    void clipUrl(id).then((url) => {
      if (current) {
        setClip({ id, url })
      }
    })
    return () => {
      current = false
    }
  }, [id])

  return clip?.id === id ? clip.url : undefined
}
