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
 * Relays a player frame's message to the controller frame. An event nobody
 * answers, as after the page navigates out of the site config, resolves; an
 * errored reply or a failed send still rejects unless the caller asked for
 * best effort. A command rejects when nobody answers. Caller options reach the
 * payload sent to the tab.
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
const input = { frameId: 1 }

function eventHandler() {
  return relayPassThrough(client.event, { fireAndForget: true })
}

function commandHandler() {
  return relayPassThrough(client.command)
}

describe('relayPassThrough', () => {
  beforeEach(() => {
    vi.mocked(tabSender).mockReset()
  })

  describe('when nobody answers', () => {
    beforeEach(() => {
      vi.mocked(tabSender).mockResolvedValue(undefined as never)
    })

    it('resolves an event', async () => {
      await expect(
        eventHandler()(input, sender, setContext)
      ).resolves.toBeUndefined()
    })

    it('rejects a command', async () => {
      await expect(commandHandler()(input, sender, setContext)).rejects.toThrow(
        RpcException
      )
    })
  })

  it('rejects an event whose handler errored', async () => {
    vi.mocked(tabSender).mockResolvedValue({
      state: 'errored',
      error: 'controller handler failed',
    })

    await expect(eventHandler()(input, sender, setContext)).rejects.toThrow(
      'controller handler failed'
    )
  })

  it('rejects an event whose send failed', async () => {
    vi.mocked(tabSender).mockRejectedValue(new RpcException('Tab not found'))

    await expect(eventHandler()(input, sender, setContext)).rejects.toThrow(
      'Tab not found'
    )
  })

  it('resolves an optional event whose send failed', async () => {
    vi.mocked(tabSender).mockRejectedValue(
      new RpcException('Receiving end does not exist.')
    )

    await expect(
      eventHandler()(input, sender, setContext, { optional: true })
    ).resolves.toBeUndefined()
  })

  it('forwards caller options to the tab', async () => {
    vi.mocked(tabSender).mockResolvedValue({
      state: 'success',
      output: undefined,
      context: {},
    })

    await eventHandler()(input, sender, setContext, {
      silent: true,
      optional: true,
    })

    const [payload] = vi.mocked(tabSender).mock.calls[0]
    expect(payload.options).toEqual({
      silent: true,
      optional: true,
      allowNoReply: true,
    })
  })
})
