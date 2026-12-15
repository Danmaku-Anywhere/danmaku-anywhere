import { describe, expect, it } from 'vitest'
import { installmentOf, partOfTitle } from './installment.js'

describe('partOfTitle', () => {
  it.each([
    ['Show Part 2', 2, 'Part 2'],
    ['Show Cour 2', 2, 'Cour 2'],
    ['Show 第二部分', 2, '第二部分'],
  ])('finds the part in %s', (title, part, token) => {
    const match = partOfTitle(title)
    expect(match?.part).toBe(part)
    expect(match && title.slice(match.index, match.index + match.length)).toBe(
      token
    )
  })

  it('finds no part in a plain title', () => {
    expect(partOfTitle('Party Show')).toBeNull()
  })
})

describe('installmentOf', () => {
  it('reads what the title says', () => {
    expect(installmentOf('Show the Movie')).toBe('movie')
    expect(installmentOf('Show 剧场版')).toBe('movie')
    expect(installmentOf('Show OVA')).toBe('ova')
    expect(installmentOf('[Group] Show OVA2')).toBe('ova')
  })

  it('takes a release with a year and no episode for a movie', () => {
    expect(installmentOf('Show', { year: 2019 })).toBe('movie')
    expect(installmentOf('Show', { year: 2019, episode: 3 })).toBeUndefined()
  })

  it('says nothing when the title gives no sign', () => {
    expect(installmentOf('Movieland')).toBeUndefined()
    expect(installmentOf('Show')).toBeUndefined()
  })
})
