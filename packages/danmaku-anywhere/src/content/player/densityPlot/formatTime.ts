/** Seconds as `m:ss`. */
export function formatTime(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A zoom span: whole seconds under a minute, `m:ss` above. */
export function formatSpan(seconds: number) {
  if (seconds < 60) {
    return `${Math.round(seconds)}s`
  }
  return formatTime(seconds)
}
