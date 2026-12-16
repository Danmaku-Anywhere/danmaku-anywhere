import { describe, expect, it } from 'vitest'
import { parseSeasonField, seasonOfTitle } from './season.js'

function numberOf(text: string) {
  const season = parseSeasonField(text)
  return season?.kind === 'number' ? season.n : null
}

describe('parseSeasonField', () => {
  it.each([
    ['2', 2],
    ['S2', 2],
    ['S02', 2],
    ['s3', 3],
    ['Season 2', 2],
    ['season2', 2],
    ['Season 02', 2],
    ['2nd Season', 2],
    ['Second Season', 2],
    ['第二季', 2],
    ['第2季', 2],
    ['第 3 季', 3],
    ['第二期', 2],
    ['二', 2],
    ['II', 2],
    ['Ⅲ', 3],
    ['86', 86],
    ['２', 2],
    ['Ｓ２', 2],
    ['第２季', 2],
    ['2期', 2],
    ['二期', 2],
    ['シーズン2', 2],
    ['シーズン２', 2],
  ])('reads %s as season %d', (text, n) => {
    expect(parseSeasonField(text)).toEqual({ kind: 'number', n })
  })

  it('reads text with no number as a named season', () => {
    expect(parseSeasonField(' Thousand-Year Blood War ')).toEqual({
      kind: 'named',
      label: 'Thousand-Year Blood War',
    })
    expect(parseSeasonField('最终季')).toEqual({
      kind: 'named',
      label: '最终季',
    })
  })

  it('has no season for empty text', () => {
    expect(parseSeasonField('  ')).toBeNull()
  })

  it('reads the spellings providers use in alternative titles', () => {
    expect(
      ['2', 'S02', '2nd Season', '第二期', 'Ⅲ', '最终季'].map(numberOf)
    ).toEqual([2, 2, 2, 2, 3, null])
  })
})

describe('seasonOfTitle', () => {
  it.each([
    ['Show S2', 2, 'S2'],
    ['Show [S2]', 2, 'S2'],
    ['Show 2nd Season', 2, '2nd Season'],
    ['Show Season 2', 2, 'Season 2'],
    ['Show 第二季', 2, '第二季'],
    ['Mob Psycho 100 II', 2, 'II'],
    ['Re:Zero 2nd Season', 2, '2nd Season'],
    ['Show S2E05', 2, 'S2'],
    ['Overlord IV', 4, 'IV'],
    ['Show: II', 2, 'II'],
    ['Show S10', 10, 'S10'],
    ['进击的巨人 第三季', 3, '第三季'],
    ['咒术回战 第2期', 2, '第2期'],
  ])('finds the season in %s', (title, n, token) => {
    const match = seasonOfTitle(title)
    expect(match?.season).toEqual({ kind: 'number', n })
    expect(match && title.slice(match.index, match.index + match.length)).toBe(
      token
    )
  })

  it.each([
    '86',
    '24',
    'Show',
    'GS2 Show',
    'Fate/Zero',
    'Steins;Gate 0',
    'Show S123',
    'Attack on Titan Final Season',
    'Show Part 2',
  ])('finds no season in %s', (title) => {
    expect(seasonOfTitle(title)).toBeNull()
  })
})
