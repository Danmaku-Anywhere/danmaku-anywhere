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
})
