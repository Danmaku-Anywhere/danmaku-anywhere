import lines from './danmaku.json'

export interface DanmakuLine {
  t: number
  text: string
}

const byEpisode = new Map<string, DanmakuLine[]>(Object.entries(lines))

export function episodeDanmaku(
  showId: string,
  season: number,
  episode: number
): DanmakuLine[] {
  return byEpisode.get(`${showId}/${season}/${episode}`) ?? []
}
