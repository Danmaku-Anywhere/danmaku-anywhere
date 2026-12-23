import { describe, expect, it } from 'vitest'
import { normalizeTitle } from './normalizeTitle.js'

describe('normalizeTitle', () => {
  it('folds width and case and turns release-name separators into spaces', () => {
    expect(normalizeTitle('Slow.Horses')).toBe('slow horses')
    expect(normalizeTitle('Ｓｈｏｗ　Ｎａｍｅ')).toBe('show name')
    expect(normalizeTitle('my_show  name')).toBe('my show name')
    expect(normalizeTitle(' - Show : ')).toBe('show')
  })

  it('keeps the marks that tell shows apart', () => {
    expect(normalizeTitle('K-ON!')).not.toBe(normalizeTitle('K-ON!!'))
    expect(normalizeTitle('WORKING!!')).not.toBe(normalizeTitle("WORKING'!!"))
    expect(normalizeTitle('Re:Zero')).toBe('re:zero')
  })

  it('does not convert between Traditional and Simplified Chinese', () => {
    expect(normalizeTitle('進擊的巨人')).not.toBe(normalizeTitle('进击的巨人'))
  })
})
