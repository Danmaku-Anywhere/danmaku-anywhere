export const STAGE_DURATION_MS = 5000

export function danmuRate(speed: number) {
  return speed / 2
}

/**
 * Media seconds a comment spends on screen. danmu divides each duration by
 * its rate, so this is longer than `STAGE_DURATION_MS` at the default speed.
 */
export function runSeconds(speed: number) {
  return STAGE_DURATION_MS / 1000 / danmuRate(Math.max(speed, 0.1))
}
