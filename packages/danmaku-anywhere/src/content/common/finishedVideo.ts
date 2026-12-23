const STORAGE_KEY = 'danmaku-anywhere-finished-video'

/**
 * Keeps the length of a finished video for the page that comes next. The
 * message to the controller passes through the background, and the page can be
 * gone before it arrives. Only works in the top frame, whose storage is the
 * one the controller reads. Sandboxed pages throw on any access to it.
 */
export function storeFinishedVideo(durationSec: number | null) {
  try {
    if (durationSec === null) {
      sessionStorage.removeItem(STORAGE_KEY)
    } else {
      sessionStorage.setItem(STORAGE_KEY, String(durationSec))
    }
  } catch {
    // The message alone has to do.
  }
}

export function takeFinishedVideo(): number | null {
  const stored = sessionStorage.getItem(STORAGE_KEY)
  sessionStorage.removeItem(STORAGE_KEY)
  const durationSec = Number(stored)
  return durationSec > 0 && Number.isFinite(durationSec) ? durationSec : null
}
