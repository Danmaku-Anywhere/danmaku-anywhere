import { describe, expect, it } from 'vitest'
import { parseReleaseName } from './parseReleaseName'

describe('parseReleaseName', () => {
  it.each([
    [
      'Die.Hard.2.1990.1080p.BluRay.REMUX.AVC.DTS-HD.MA.5.1.mkv',
      { title: 'Die Hard 2' },
    ],
    [
      'Slow.Horses.S05E02.Incommunicado.1080p.ATVP.WEB-DL.DDP5.1.H.264-NTb.mkv',
      { title: 'Slow Horses', season: 5, episode: 2 },
    ],
    [
      'The_Expanse_S03E10_1080p_WEBRip_x265.mp4',
      { title: 'The Expanse', season: 3, episode: 10 },
    ],
    [
      'Blade.Runner.2049.2017.2160p.UHD.BluRay.x265-TERMiNAL',
      { title: 'Blade Runner 2049' },
    ],
    ['1917.2019.1080p.WEBRip.x264.mkv', { title: '1917' }],
    [
      'Spider-Man.No.Way.Home.2021.1080p.WEB-DL',
      { title: 'Spider-Man No Way Home' },
    ],
    [
      'Mr.Robot.S01E01-E02.720p.HDTV',
      { title: 'Mr Robot', season: 1, episode: 1 },
    ],
    ['Firefly.1x05.Safe.mkv', { title: 'Firefly', season: 1, episode: 5 }],
    ['Die Hard 2 (1990) 1080p BluRay x264.mkv', { title: 'Die Hard 2' }],
  ])('reads the scene name %s', (name, expected) => {
    expect(parseReleaseName(name)).toEqual(expected)
  })

  it.each([
    ['[Group] Title - 05 [1080p][CHS].mp4', { title: 'Title', episode: 5 }],
    [
      '[SubsPlease] Sousou no Frieren - 12v2 (1080p) [ABCD1234].mkv',
      { title: 'Sousou no Frieren', episode: 12 },
    ],
    ['[Group][Dr. Stone][05][1080p][GB]', { title: 'Dr. Stone', episode: 5 }],
    [
      '[Group] Overlord S4 - 02 [1080p]',
      { title: 'Overlord', season: 4, episode: 2 },
    ],
    [
      '[桜都字幕组] 葬送的芙莉莲 / Sousou no Frieren [05][1080p][简繁内封]',
      { title: '葬送的芙莉莲', episode: 5 },
    ],
    [
      '【喵萌奶茶屋】★01月新番★[某科学的超电磁炮][第05话][1080p]',
      { title: '★01月新番★ 某科学的超电磁炮', episode: 5 },
    ],
    ['[Group] Movie Title [1080p]', { title: 'Movie Title' }],
    [
      '[FansubGroup] Narouto S1E05 [1080p]',
      { title: 'Narouto', season: 1, episode: 5 },
    ],
  ])('reads the fansub name %s', (name, expected) => {
    expect(parseReleaseName(name)).toEqual(expected)
  })

  it.each([
    'Just A Movie Title',
    'Breaking Bad S05E14 Ozymandias',
    'Space Odyssey S1E5 A Space Odyssey 2001',
    'Dr. Stone S1E1',
    "Charlotte's Web",
    'Magnum Opus Season 2',
    'Title - 05',
    '进击的巨人 第二季 第十二集',
    '【独家】进击的巨人 第二季 第十二集',
    '【独家】进击的巨人 第2季 第12集',
    '[独家] 进击的巨人',
    'Blade Runner 2049',
    'some.video.mp4',
    '',
  ])('leaves the ordinary title %s alone', (title) => {
    expect(parseReleaseName(title)).toBeNull()
  })

  it('gives up when nothing is left for the title', () => {
    expect(parseReleaseName('S01E01.1080p.WEB-DL.mkv')).toBeNull()
  })
})
