/** Seconds as `m:ss`. */
export function formatTime(seconds: number) {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** A point in an episode, which can lie before its start or past an hour. */
export function formatEpisodeTime(seconds: number) {
  const total = Math.round(seconds)
  const abs = Math.abs(total)
  const sign = total < 0 ? '-' : ''
  const hours = Math.floor(abs / 3600)
  if (hours === 0) {
    return `${sign}${formatTime(abs)}`
  }
  const minutes = String(Math.floor((abs % 3600) / 60)).padStart(2, '0')
  return `${sign}${hours}:${minutes}:${String(abs % 60).padStart(2, '0')}`
}

/** A zoom span: whole seconds under a minute, `m:ss` above. */
export function formatSpan(seconds: number) {
  if (seconds < 60) {
    return `${Math.round(seconds)}s`
  }
  return formatTime(seconds)
}
