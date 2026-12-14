import { describe, expect, it } from 'vitest'
import { createFakeStorageAreasApi } from './createFakeStorageAreasApi'

describe('createFakeStorageAreasApi', () => {
  it('stores values the way Chrome 159 serializes them', async () => {
    const { local } = createFakeStorageAreasApi()
    const cycle: Record<string, unknown> = { v: 1 }
    cycle.self = cycle

    await local.set({
      date: new Date(0),
      map: new Map([['a', 1]]),
      nested: { a: undefined, b: null, c: Number.NaN, d: () => 1 },
      list: [1, undefined, Number.POSITIVE_INFINITY, Symbol('x')],
      instance: new (class {
        x = 1
      })(),
      negativeZero: -0,
      cycle,
      dropped: undefined,
      fn: () => 1,
    })

    expect(await local.get(null)).toEqual({
      date: {},
      map: {},
      nested: { b: null },
      list: [1, null, null, null],
      instance: { x: 1 },
      negativeZero: 0,
      cycle: { v: 1, self: null },
    })
  })

  it('keeps the stored value when a key is set to undefined', async () => {
    const { local } = createFakeStorageAreasApi()
    await local.set({ keep: 1 })

    await local.set({ keep: undefined })

    expect(await local.get('keep')).toEqual({ keep: 1 })
  })

  it('reports the serialized value to onChanged', async () => {
    const { local } = createFakeStorageAreasApi()
    const reported: unknown[] = []
    local.onChanged.addListener((changes) => reported.push(changes))

    await local.set({ evt: { d: new Date(0), u: undefined } })
    await local.set({ evt: { d: new Date(5) } })

    expect(reported).toEqual([{ evt: { newValue: { d: {} } } }])
  })

  it('rejects a sync write over the per-item quota and keeps the old value', async () => {
    const { sync, local } = createFakeStorageAreasApi()
    await sync.set({ big: 'small' })

    await expect(sync.set({ big: 'x'.repeat(9_000) })).rejects.toThrow(
      'QUOTA_BYTES_PER_ITEM quota exceeded'
    )
    await local.set({ big: 'x'.repeat(9_000) })

    expect(await sync.get('big')).toEqual({ big: 'small' })
  })

  it('rejects a sync write that takes the area over its total quota', async () => {
    const { sync } = createFakeStorageAreasApi()
    const chunk = 'x'.repeat(8_000)
    await sync.set(
      Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`k${i}`, chunk]))
    )

    await expect(sync.set({ k12: chunk })).rejects.toThrow(
      'QUOTA_BYTES quota exceeded'
    )
  })

  it('serializes the defaults passed to get', async () => {
    const { local } = createFakeStorageAreasApi()
    const fallback = { when: new Date(0), list: [1] }

    const result = await local.get({ missing: fallback })

    expect(result).toEqual({ missing: { when: {}, list: [1] } })
    expect(result.missing).not.toBe(fallback)
  })

  it('gives each onChanged listener its own copy of the change', async () => {
    const { local } = createFakeStorageAreasApi()
    const seen: unknown[] = []
    local.onChanged.addListener((changes) => {
      const { newValue } = changes.key
      if (Array.isArray(newValue)) {
        newValue.push('mutated')
      }
    })
    local.onChanged.addListener((changes) => seen.push(changes.key.newValue))

    await local.set({ key: ['stored'] })

    expect(seen).toEqual([['stored']])
    expect(await local.get('key')).toEqual({ key: ['stored'] })
  })

  it('stores an own __proto__ key as data', async () => {
    const { local } = createFakeStorageAreasApi()

    await local.set({ value: JSON.parse('{"__proto__": {"polluted": true}}') })

    const { value } = await local.get('value')
    expect(Object.keys(value as object)).toEqual(['__proto__'])
    expect(Object.getPrototypeOf(value)).toBe(Object.prototype)
  })
})
