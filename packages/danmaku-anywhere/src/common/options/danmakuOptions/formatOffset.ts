function formatSeconds(seconds: number): string {
  return Number.parseFloat(seconds.toFixed(3)).toString()
}

export function formatOffset(value: number): string {
  const abs = Math.abs(value)
  let sign = ''
  if (value > 0) {
    sign = '+'
  } else if (value < 0) {
    sign = '-'
  }
  if (abs < 1000) {
    return `${sign}${abs}ms`
  }
  if (abs < 60000) {
    return `${sign}${formatSeconds(abs / 1000)}s`
  }
  const minutes = Math.floor(abs / 60000)
  const seconds = formatSeconds((abs - minutes * 60000) / 1000)
  const padded = Number.parseFloat(seconds) < 10 ? `0${seconds}` : seconds
  return `${sign}${minutes}:${padded}`
}

/** The style page's offset scrubber steps, shared with the in-video controls. */
export const OFFSET_STEPS = { step: 10, fastStep: 100, slowStep: 1 }
