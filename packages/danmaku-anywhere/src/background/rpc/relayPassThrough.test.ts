import { beforeEach, describe, expect, it, vi } from 'vitest'
import { relayPassThrough } from '@/background/rpc/relayPassThrough'
import { createContentRpcClient } from '@/common/rpc/client'
import { tabSender } from '@/common/rpc/sender'
import type { RPCDef } from '@/common/rpc/types'
import { RpcException } from '@/common/rpc/types'

vi.mock('@/common/rpc/sender', () => ({
  tabSender: vi.fn(),
  chromeSender: vi.fn(),
}))

/**
 * Relays a player frame's message to the controller frame when the controller
 * no longer answers, as after the page navigates out of the site config. An
 * event resolves quietly; a command still rejects.
 */

type RelayMethods = {
  event: RPCDef<{ frameId: number }, void>
  command: RPCDef<{ frameId: number }, void>
}

const client = createContentRpcClient<RelayMethods>()
const sender = {
  tab: { id: 7, index: 0, windowId: 1 },
} as chrome.runtime.MessageSender
const setContext = vi.fn()

describe('relayPassThrough', () => {
  beforeEach(() => {
    vi.mocked(tabSender).mockResolvedValue(undefined as never)
  })

  it('resolves a fire-and-forget event nobody answers', async () => {
    const handler = relayPassThrough(client.event, { fireAndForget: true })

    await expect(
      handler({ frameId: 1 }, sender, setContext)
    ).resolves.toBeUndefined()
  })

  it('rejects a command nobody answers', async () => {
    const handler = relayPassThrough(client.command)

    await expect(handler({ frameId: 1 }, sender, setContext)).rejects.toThrow(
      RpcException
    )
  })
})
