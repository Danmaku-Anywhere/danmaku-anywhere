import { describe, expect, it, vi } from 'vitest'

import '@/common/localization/i18n'

import { MediaInfo } from './MediaInfo'

/**
 * The title mapping key is the media identity: the normalized title and the
 * season the decorator names. Every spelling of a numbered season gives one
 * key, a page with no season is not season 1, and a named season keeps its
 * own key.
 */

vi.unmock('@/common/localization/i18n')

function keyOf(title: string, seasonDecorator?: string) {
  return new MediaInfo({ title, seasonDecorator }).getKey()
}

describe('MediaInfo.getKey', () => {
  it.each([
    '2',
    '02',
    'S2',
    'S02',
    'Season 2',
    '2nd Season',
    '第二季',
    '第2季',
  ])('gives season %s the same key', (seasonDecorator) => {
    expect(keyOf('Show', seasonDecorator)).toBe(keyOf(' show ', 'S2'))
  })

  it('keeps a page with no season apart from season 1', () => {
    expect(keyOf('Show')).not.toBe(keyOf('Show', '1'))
  })

  it('keys a named season by its name', () => {
    expect(keyOf('Bleach', 'Thousand-Year Blood War')).not.toBe(keyOf('Bleach'))
    expect(
      new MediaInfo({
        title: 'Bleach',
        seasonDecorator: 'Thousand-Year Blood War',
      }).identity.season
    ).toEqual({ kind: 'named', label: 'thousand-year blood war' })
  })
})

describe('MediaInfo.toString', () => {
  it('leaves out the episode when the page names none', () => {
    expect(
      new MediaInfo({ title: 'Show', seasonDecorator: 'S2' }).toString()
    ).toBe('Show Season 2')
    expect(new MediaInfo({ title: 'Show', episode: 3 }).toString()).toBe(
      'Show Episode 3'
    )
  })
})

describe('MediaInfo.equals', () => {
  it('tells two years of one title apart', () => {
    const a = new MediaInfo({ title: 'Show', episode: 1, year: 1999 })
    const b = new MediaInfo({ title: 'Show', episode: 1, year: 2011 })

    expect(a.equals(b)).toBe(false)
    expect(
      a.equals(new MediaInfo({ title: 'Show', episode: 1, year: 1999 }))
    ).toBe(true)
  })
})
