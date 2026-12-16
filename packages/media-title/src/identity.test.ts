import { describe, expect, it } from 'vitest'
import { identityKey, toIdentity } from './identity.js'

function keyOf(parsed: Parameters<typeof toIdentity>[0]) {
  return identityKey(toIdentity(parsed))
}

describe('identityKey', () => {
  it('gives every spelling of the same season one key', () => {
    const key = keyOf({ title: 'Show', season: { kind: 'number', n: 2 } })
    expect(keyOf({ title: ' show ', season: { kind: 'number', n: 2 } })).toBe(
      key
    )
    expect(key).toBe('[1,"show",["n",2],null,null]')
  })

  it('keeps no season apart from season 1', () => {
    expect(keyOf({ title: 'Show' })).not.toBe(
      keyOf({ title: 'Show', season: { kind: 'number', n: 1 } })
    )
  })

  it('keeps season 2 apart from a season named "2"', () => {
    expect(
      keyOf({ title: 'Show', season: { kind: 'named', label: '2' } })
    ).not.toBe(keyOf({ title: 'Show', season: { kind: 'number', n: 2 } }))
  })

  it('keeps parts and installments apart', () => {
    const tv = keyOf({ title: 'Show' })
    expect(keyOf({ title: 'Show', part: 2 })).not.toBe(tv)
    expect(keyOf({ title: 'Show', installment: 'movie' })).not.toBe(tv)
  })

  it('normalizes a named season like a title', () => {
    expect(
      toIdentity({
        title: 'Bleach',
        season: { kind: 'named', label: 'Thousand-Year  Blood War' },
      }).season
    ).toEqual({ kind: 'named', label: 'thousand-year blood war' })
  })
})
