import { describe, expect, it } from 'vitest'
import { findConfidentMatch } from './confidentMatch'

/**
 * A fallback source mounts comments without asking anyone, so only a result
 * with the same title, the same season number, a series type and a compatible
 * year is a match, and only when nothing else fits as well. Results that are
 * the right show but not certain are offered for the user to choose from.
 */

interface Item {
  title: string
  type: string
  year?: number
  alternativeTitles?: string[]
}

function item(title: string, rest: Partial<Item> = {}): Item {
  return { title, type: 'tvseries', ...rest }
}

function matchTitle(
  wanted: Parameters<typeof findConfidentMatch>[0],
  candidates: Item[]
) {
  return findConfidentMatch(wanted, candidates).match?.title
}

describe('findConfidentMatch', () => {
  it.each([
    ['Frieren', 'FRIEREN'],
    ['Re:Zero', 'Re：Zero'],
    ['葬送的芙莉莲', '葬送的芙莉蓮'],
    ['Spy x Family', 'SPY×FAMILY'],
    ['86', '86'],
    ['Show', 'Show Season 1'],
    ['Show 第一季', 'Show'],
  ])('for %s takes %s', (title, found) => {
    expect(matchTitle({ title }, [item(found)])).toBe(found)
  })

  it.each([
    ['a longer title', 'Show', 'Show: The Other One'],
    ['a shorter title', 'Show: Arc Name', 'Show'],
    ['a sequel told apart by a mark', 'K-ON!', 'K-ON!!'],
    ['a sequel', 'Show', 'Show 第二季'],
    ['a sequel in Roman numerals', 'Overlord', 'Overlord II'],
    ['the first season of a sequel', 'Show S2', 'Show'],
    ['a second part', 'Show Season 2', 'Show Season 2 Part 2'],
  ])('refuses %s', (_name, title, found) => {
    expect(matchTitle({ title }, [item(found)])).toBeUndefined()
  })

  it('goes by the season the page shows', () => {
    const results = [item('Show'), item('Show 第二季'), item('Show 第三季')]

    expect(matchTitle({ title: 'Show', seasonDecorator: 'S2' }, results)).toBe(
      'Show 第二季'
    )
    expect(
      matchTitle({ title: 'Show', seasonDecorator: 'S4' }, results)
    ).toBeUndefined()
  })

  it('offers the show when the page season is not a number', () => {
    const results = [item('Show'), item('Show 第二季'), item('Other')]

    const { match, offer } = findConfidentMatch(
      { title: 'Show', seasonDecorator: 'Final Season' },
      results
    )

    expect(match).toBeUndefined()
    expect(offer).toEqual(results.slice(0, 2))
  })

  it('never matches when title and page disagree about the season', () => {
    expect(
      matchTitle({ title: 'Show S2', seasonDecorator: 'S3' }, [
        item('Show S2'),
        item('Show S3'),
      ])
    ).toBeUndefined()
  })

  it.each(['movie', 'OVA', '电影'])('refuses a %s of the same name', (type) => {
    expect(matchTitle({ title: 'Show' }, [item('Show', { type })])).toBe(
      undefined
    )
  })

  it('refuses a remake from another year', () => {
    const wanted = { title: 'Show', year: 2011 }

    expect(matchTitle(wanted, [item('Show', { year: 2025 })])).toBeUndefined()
    expect(matchTitle(wanted, [item('Show', { year: 2012 })])).toBe('Show')
    expect(matchTitle(wanted, [item('Show')])).toBe('Show')
  })

  it('offers several results that fit equally well', () => {
    const results = [item('Show'), item('Show', { year: 2020 })]

    expect(findConfidentMatch({ title: 'Show' }, results)).toEqual({
      match: undefined,
      offer: results,
    })
  })

  it('knows the show by an alternative title', () => {
    expect(
      matchTitle({ title: 'Frieren' }, [
        item('葬送的芙莉莲', { alternativeTitles: ['Frieren'] }),
      ])
    ).toBe('葬送的芙莉莲')
  })

  it('matches nothing for a title made only of marks', () => {
    expect(findConfidentMatch({ title: '~' }, [item('...')])).toEqual({
      offer: [],
    })
  })
})
