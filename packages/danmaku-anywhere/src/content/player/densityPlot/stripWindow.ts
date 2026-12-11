export interface StripWindow {
  start: number
  end: number
}

/**
 * The stretch of video the alignment strip shows: `span` seconds centred on
 * `currentTime`, slid back inside the video near either end.
 */
export function stripWindow(
  currentTime: number,
  duration: number,
  span: number
): StripWindow {
  if (!Number.isFinite(duration) || duration <= 0) {
    return { start: 0, end: 0 }
  }
  const width = Math.min(span, duration)
  const start = Math.min(duration - width, Math.max(0, currentTime - width / 2))
  return { start, end: start + width }
}
