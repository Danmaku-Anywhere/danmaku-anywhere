import { describe, expect, it } from 'vitest'
import {
  normalizeReleaseName,
  readReleaseName,
} from './normalizeReleaseName.js'

describe('normalizeReleaseName', () => {
  it.each([
    ['Die.Hard.2.1990.1080p.BluRay.REMUX.AVC.DTS-HD.MA.5.1.mkv', 'Die Hard 2'],
    [
      'Slow.Horses.S05E02.Incommunicado.1080p.ATVP.WEB-DL.DDP5.1.H.264-NTb.mkv',
      'Slow Horses S05E02 Incommunicado',
    ],
    ['The_Expanse_S03E10_1080p_WEBRip_x265', 'The Expanse S03E10'],
    [
      'Blade.Runner.2049.2017.2160p.UHD.BluRay.x265-TERMiNAL',
      'Blade Runner 2049',
    ],
    ['1917.2019.1080p.WEBRip.x264.mkv', '1917'],
    ['Doctor.Who.2005.S01E01.Rose.1080p.mkv', 'Doctor Who S01E01 Rose'],
    ['S.W.A.T.2017.S05E02.1080p.WEB-DL.mkv', 'S.W.A.T. S05E02'],
    ['A.Quiet.Place.2018.1080p.BluRay.x264', 'A Quiet Place'],
    ['Die Hard 2 (1990) 1080p BluRay x264.mkv', 'Die Hard 2'],
    ['Some.Show.S01E01.mkv', 'Some Show S01E01'],
  ])('cleans the scene name %s', (name, expected) => {
    expect(normalizeReleaseName(name)).toBe(expected)
  })

  it.each([
    ['[Group] Title - 05 [1080p][CHS].mp4', 'Title - E05'],
    [
      '[SubsPlease] Sousou no Frieren - 12v2 (1080p) [ABCD1234].mkv',
      'Sousou no Frieren - E12',
    ],
    ['[Group][Dr. Stone][05][1080p][GB]', 'Dr. Stone E05'],
    ['[Group] Overlord S4 - 02 [1080p]', 'Overlord S4 - E02'],
    ['[Group] Show Name Season 2 - 05 [1080p]', 'Show Name Season 2 - E05'],
    ['[Group] 葬送的芙莉莲 第05话 [1080p][简繁内封]', '葬送的芙莉莲 第05话'],
    ['[Group] Movie Title [1080p]', 'Movie Title'],
  ])('cleans the fansub name %s', (name, expected) => {
    expect(normalizeReleaseName(name)).toBe(expected)
  })

  it.each([
    'Just A Movie Title',
    'Breaking Bad S05E14 Ozymandias',
    'Show Season 2 Episode 5 1080p HD',
    'Blade Runner 2049 4K',
    'Dune (2021) 4K HDR',
    'Dr. Stone S1E1',
    'Re:Zero S2E1',
    'Title - 05',
    '某剧 第二季 第十二集 1080P',
    '【独家】进击的巨人 第二季 第十二集',
    '[独家] 进击的巨人 第二季 第12集',
    'Dr.Stone',
    '',
  ])('leaves the page title %s alone', (title) => {
    expect(normalizeReleaseName(title)).toBeNull()
  })

  it.each([
    ['Firefly.1x05.Safe.mkv', 'Firefly S1E05 Safe'],
    ['Movie.H.264.mkv', 'Movie'],
    ['Show.S02E03.x.265.mkv', 'Show S02E03'],
    ['Blade.Runner.2049.1080p.mkv', 'Blade Runner 2049'],
    ['[Group] Show [2021] [1080p].mp4', 'Show'],
    ['[Group] Show (2021) - 05 [1080p].mp4', 'Show - E05'],
  ])('reads the file name %s', (name, expected) => {
    expect(normalizeReleaseName(name)).toBe(expected)
  })

  it.each([
    '1080p',
    '720p',
    '2160p',
    '1080i',
    '4K',
    'BluRay',
    'Blu-ray',
    'BDRip',
    'BRRip',
    'REMUX',
    'WEB-DL',
    'WEBDL',
    'WEBRip',
    'HDTV',
    'DVDRip',
    'x264',
    'x265',
    'h264',
    'H.264',
    'HEVC',
    'AV1',
    '10bit',
    '8-bit',
    'HDR',
    'HDR10',
  ])('cuts the title at %s on its own', (token) => {
    expect(normalizeReleaseName(`Movie.Title.${token}`)).toBe('Movie Title')
  })

  it.each(['S01E01.1080p.WEB-DL.mkv', '1x05.mkv', '[Group] [1080p].mkv'])(
    'gives up on the file name %s with no title',
    (name) => {
      expect(normalizeReleaseName(name)).toBeNull()
    }
  )
})

describe('readReleaseName', () => {
  it.each([
    ['Die.Hard.2.1990.1080p.BluRay.mkv', 1990],
    ['Doctor.Who.2005.S01E01.Rose.1080p.mkv', 2005],
    ['[Group] Show [2021] [1080p].mp4', 2021],
    ['Blade.Runner.2049.2017.2160p.UHD.BluRay', 2017],
  ])('keeps the release year of %s', (name, year) => {
    expect(readReleaseName(name)?.year).toBe(year)
  })

  it.each([
    'Blade.Runner.2049.1080p.mkv',
    'Slow.Horses.S05E02.1080p.WEB-DL.mkv',
  ])('has no release year for %s', (name) => {
    expect(readReleaseName(name)?.year).toBeUndefined()
  })
})
