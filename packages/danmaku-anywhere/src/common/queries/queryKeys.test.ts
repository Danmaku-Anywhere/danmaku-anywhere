import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it } from 'vitest'
import { seasonQueryKeys } from './queryKeys'

describe('seasonQueryKeys', () => {
  it('keeps search results fresh when the library seasons are invalidated', async () => {
    const client = new QueryClient()
    const searchKey = seasonQueryKeys.search({
      keyword: 'harbor',
      providerConfigId: 'example',
    })
    const manyKey = seasonQueryKeys.many({ id: 1 })
    client.setQueryData(searchKey, [])
    client.setQueryData(manyKey, [])

    await client.invalidateQueries({ queryKey: seasonQueryKeys.all() })

    expect(client.getQueryState(searchKey)?.isInvalidated).toBe(false)
    expect(client.getQueryState(manyKey)?.isInvalidated).toBe(true)
  })
})
