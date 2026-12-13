import { beforeEach, describe, expect, it } from 'vitest'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { ExtensionRuntimeApiSymbol } from '@/common/platform/ExtensionRuntimeApi'
import { NetRequestApiSymbol } from '@/common/platform/NetRequestApi'
import { createFakeExtensionRuntimeApi } from '@/tests/platform/createFakeExtensionRuntimeApi'
import {
  createFakeNetRequestApi,
  type FakeNetRequestApi,
} from '@/tests/platform/createFakeNetRequestApi'
import { container } from '../ioc'
import { setSessionHeader } from './setSessionHeader'

function useExtensionOptions(options: { restrictInitiatorDomain?: boolean }) {
  container.rebind<unknown>(ExtensionOptionsService).toConstantValue({
    get: async () => options,
  })
}

describe('setSessionHeader', () => {
  let netRequest: FakeNetRequestApi

  beforeEach(() => {
    netRequest = createFakeNetRequestApi()
    container.rebind(NetRequestApiSymbol).toConstantValue(netRequest)
    container
      .rebind(ExtensionRuntimeApiSymbol)
      .toConstantValue(createFakeExtensionRuntimeApi())
    useExtensionOptions({})
  })

  it('should set session header and return remove function', async () => {
    const removeCall = await setSessionHeader('https://example.com', {
      'X-Test': '1',
    })
    const rules = netRequest.sessionRules
    expect(rules).toHaveLength(1)
    expect(rules[0].id).toBeGreaterThan(0)
    expect(rules[0].action.requestHeaders?.[0].header).toBe('X-Test')

    await removeCall.removeRule()
    expect(netRequest.sessionRules).toHaveLength(0)
  })

  it('should remove the rule when going out of scope', async () => {
    {
      await using _ = await setSessionHeader('https://example.com', {
        'X-Test': '1',
      })
      expect(netRequest.sessionUpdates).toBe(1)
      expect(netRequest.sessionRules).toHaveLength(1)
    }
    expect(netRequest.sessionUpdates).toBe(2)
    expect(netRequest.sessionRules).toHaveLength(0)
  })

  it('should prevent race conditions and ensure unique IDs with concurrent calls', async () => {
    const iterations = 10

    // Without the allocator's mutex, concurrent calls would all read the same
    // rules and pick the same id.
    await Promise.all(
      Array.from({ length: iterations }, (_, i) => {
        return setSessionHeader(`https://example.com/${i}`, {
          'X-Test': `${i}`,
        })
      })
    )

    const ids = netRequest.sessionRules.map((r) => r.id)
    expect(ids).toHaveLength(iterations)
    expect(new Set(ids).size).toBe(iterations)

    const sortedIds = ids.toSorted((a, b) => a - b)
    for (let i = 1; i < sortedIds.length; i++) {
      expect(sortedIds[i]).toBe(sortedIds[i - 1] + 1)
    }
  })

  it('should respect useInitiatorDomains option', async () => {
    {
      const res = await setSessionHeader('https://example.com', {})
      expect(netRequest.sessionRules).toHaveLength(1)
      expect(netRequest.sessionRules[0].condition.initiatorDomains).toEqual([
        'test-extension-id',
      ])
      await res.removeRule()
    }

    {
      useExtensionOptions({ restrictInitiatorDomain: false })

      const res = await setSessionHeader('https://example.com', {})
      expect(netRequest.sessionRules).toHaveLength(1)
      expect(
        netRequest.sessionRules[0].condition.initiatorDomains
      ).toBeUndefined()
      await res.removeRule()
    }
  })
})
