import { describe, expect, it } from 'vitest'
import { exportPath, withUniqueNames } from './exportPath'

describe('exportPath', () => {
  it.each([
    [['custom', 'Show', 'S1', '01.xml'], 'custom/Show/S1/01.xml'],
    [['custom', '', '01.xml'], 'custom/01.xml'],
    [['custom', '..', '.', '.. ', '01.xml'], 'custom/01.xml'],
    [['custom', '..\\..\\01.xml'], 'custom/.._.._01.xml'],
    [['custom', 'AC/DC', '01.xml'], 'custom/AC_DC/01.xml'],
    [['custom', 'Show ', 'Special...', '01.xml'], 'custom/Show/Special/01.xml'],
    [['custom', 'Show. .', '01.xml'], 'custom/Show/01.xml'],
    [['custom', '...', '01.xml'], 'custom/01.xml'],
    [['custom', 'Con', 'NUL.xml'], 'custom/Con_/NUL_.xml'],
    [['custom', 'Conan', '01.xml'], 'custom/Conan/01.xml'],
  ])('joins %j', (segments, expected) => {
    expect(exportPath(segments)).toBe(expected)
  })
})

describe('withUniqueNames', () => {
  function rename(names: string[]) {
    return withUniqueNames(names.map((name) => ({ name }))).map((f) => f.name)
  }

  it('numbers repeated names and leaves the rest alone', () => {
    expect(rename(['a/01.xml', 'b/01.xml', 'a/01.xml', 'a/01.xml'])).toEqual([
      'a/01.xml',
      'b/01.xml',
      'a/01 (2).xml',
      'a/01 (3).xml',
    ])
  })

  it('skips numbers another file already uses', () => {
    expect(rename(['01.xml', '01 (2).xml', '01.xml'])).toEqual([
      '01.xml',
      '01 (2).xml',
      '01 (3).xml',
    ])
  })

  it('numbers names that are the same once trimmed', () => {
    expect(
      rename([exportPath(['Show ', '01.xml']), exportPath(['Show', '01.xml'])])
    ).toEqual(['Show/01.xml', 'Show/01 (2).xml'])
  })

  it('treats names that differ only in case as the same', () => {
    expect(rename(['OVA.xml', 'ova.xml'])).toEqual(['OVA.xml', 'ova (2).xml'])
  })
})
