import { fakeBrowser } from '@webext-core/fake-browser'
import { describe, expect, it, vi } from 'vitest'
import { OptionsStorage } from './OptionsStorage'

/**
 * OptionsStorage over fake chrome.storage. A split store is read with one
 * storage call and written with one, so neither can interleave with another
 * context's write, and it goes back to one item once it fits again. Watchers
 * hear about a write that only touched a part's chunks once the store reads
 * whole again.
 */

interface Data {
  font: string
  list: string[]
}

function createStorage() {
  return new OptionsStorage<Data>({
    key: 'store',
    area: 'sync',
    parts: ['list'],
  })
}

describe('OptionsStorage', () => {
  it('writes a split store in one call and reads it in one call', async () => {
    const storage = createStorage()
    const set = vi.spyOn(fakeBrowser.storage.sync, 'set')
    const get = vi.spyOn(fakeBrowser.storage.sync, 'get')
    const envelope = {
      data: { font: 'serif', list: ['a'.repeat(5000), 'b'.repeat(5000)] },
      version: 2,
    }

    await storage.write(envelope)
    expect(set).toHaveBeenCalledTimes(1)
    get.mockClear()

    expect(await storage.read()).toEqual(envelope)
    expect(get).toHaveBeenCalledTimes(1)
  })

  it('goes back to one item once the store fits again', async () => {
    const storage = createStorage()
    await storage.write({
      data: { font: 'serif', list: ['a'.repeat(9000)] },
      version: 2,
    })

    await storage.write({ data: { font: 'serif', list: ['a'] }, version: 2 })

    const stored = await fakeBrowser.storage.sync.get(null)
    expect(stored).toEqual({
      store: { data: { font: 'serif', list: ['a'] }, version: 2 },
      'store.list.0': '',
      'store.list.1': '',
    })
    expect(await storage.read()).toEqual({
      data: { font: 'serif', list: ['a'] },
      version: 2,
    })
  })

  it('tells watchers about a write that changed only chunks, once it reads whole', async () => {
    const storage = createStorage()
    const big = 'a'.repeat(9000)
    await storage.write({ data: { font: 'serif', list: [big] }, version: 2 })
    const listener = vi.fn()
    storage.watch(listener)

    const lastChunk = (await fakeBrowser.storage.sync.get('store.list.1'))[
      'store.list.1'
    ]
    await fakeBrowser.storage.sync.set({ 'store.list.1': 'torn' })
    await fakeBrowser.storage.sync.set({ 'store.list.1': lastChunk })

    await vi.waitFor(() => {
      expect(listener).toHaveBeenCalledWith({
        data: { font: 'serif', list: [big] },
        version: 2,
      })
    })
  })
})
