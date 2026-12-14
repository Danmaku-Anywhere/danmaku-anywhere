import { describe, expect, it } from 'vitest'
import { createFakeTab } from './createFakeTab'
import { createFakeTabsApi } from './createFakeTabsApi'

describe('createFakeTabsApi', () => {
  it('leaves discarded tabs out of a query for live ones', async () => {
    const tabs = createFakeTabsApi([
      createFakeTab({ id: 1 }),
      createFakeTab({ id: 2, discarded: true }),
    ])

    const live = await tabs.query({ discarded: false })

    expect(live.map((tab) => tab.id)).toEqual([1])
  })
})
