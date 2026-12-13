import { describe, expect, it } from 'vitest'
import { parseMediaTitle } from './parseMediaTitle.js'

describe('parseMediaTitle', () => {
  it.each([
    [
      'Slow.Horses.S05E02.Incommunicado.1080p.ATVP.WEB-DL.DDP5.1.H.264-NTb.mkv',
      { title: 'Slow Horses', season: 'S05', episode: 2, year: undefined },
    ],
    [
      'Die.Hard.2.1990.1080p.BluRay.REMUX.mkv',
      {
        title: 'Die Hard 2',
        season: undefined,
        episode: undefined,
        year: 1990,
      },
    ],
    [
      'Firefly.1x05.Safe.mkv',
      { title: 'Firefly', season: 'S1', episode: 5, year: undefined },
    ],
    [
      '[Group] 葬送的芙莉莲 第05话 [1080p].mp4',
      { title: '葬送的芙莉莲', season: undefined, episode: 5, year: undefined },
    ],
    [
      '某剧 第二季 第十二集',
      { title: '某剧', season: '第二季', episode: 12, year: undefined },
    ],
    [
      'Breaking Bad S05E14 Ozymandias',
      { title: 'Breaking Bad', season: 'S05', episode: 14, year: undefined },
    ],
  ])('reads %s', (text, expected) => {
    expect(parseMediaTitle(text)).toEqual(expected)
  })
})
