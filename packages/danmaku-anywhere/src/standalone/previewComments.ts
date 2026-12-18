import type { CommentEntity } from '@danmaku-anywhere/danmaku-model'
import type { DanmakuLine } from '@danmaku-anywhere/mock-site/danmaku'

const VIDEO_SECONDS = 120
const WHITE = 16777215
const COLORS = [WHITE, WHITE, WHITE, 16711680, 65280, 255, 16776960]
const SCROLL = 1
const BOTTOM = 4
const TOP = 5

function random(seed: number) {
  let state = seed
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296
    return state / 4294967296
  }
}

function timeMarks(label: string): CommentEntity[] {
  const marks: CommentEntity[] = []
  for (let second = 0; second < VIDEO_SECONDS; second += 10) {
    marks.push({
      p: `${second},${TOP},${WHITE},preview-mark-${second}`,
      m: `${label} ${second}s`,
    })
  }
  return marks
}

function style(next: () => number) {
  const mode = next() < 0.85 ? SCROLL : BOTTOM
  const color = COLORS[Math.floor(next() * COLORS.length)]
  return `${mode},${color}`
}

// Dense around the bursts so the timeline has peaks to align against, and a
// comment at every tenth second that names it, to read the offset off the
// video's clock.
function fillerComments(next: () => number): CommentEntity[] {
  const comments: CommentEntity[] = []
  const bursts = [18, 47, 83, 105]
  for (let i = 0; i < 240; i++) {
    const burst = bursts[i % bursts.length]
    const nearBurst = next() < 0.6
    const time = nearBurst ? burst + (next() - 0.5) * 6 : next() * VIDEO_SECONDS
    comments.push({
      p: `${Math.max(0, time).toFixed(2)},${style(next)},preview-${i}`,
      m: nearBurst ? `burst at ${burst}s` : `comment ${i}`,
    })
  }
  return comments
}

export function createPreviewComments(
  seed: number,
  label: string,
  lines: DanmakuLine[]
): CommentEntity[] {
  const next = random(seed)
  const body =
    lines.length === 0
      ? fillerComments(next)
      : lines.map((line, i) => ({
          p: `${line.t.toFixed(2)},${style(next)},preview-${i}`,
          m: line.text,
        }))

  return [...timeMarks(label), ...body].sort(
    (a, b) => Number.parseFloat(a.p) - Number.parseFloat(b.p)
  )
}
