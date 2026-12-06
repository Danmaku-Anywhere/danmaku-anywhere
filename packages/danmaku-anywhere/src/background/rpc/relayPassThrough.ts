import type { TabRPCClientMethod } from '@/common/rpc/client'
import type { RRPServerHandler } from '@/common/rpc/server'
import type { AnyRPCDef, RpcOptions } from '@/common/rpc/types'
import { RpcException } from '@/common/rpc/types'

interface RelayPassThroughOptions {
  /**
   * The relay reaches every frame in the tab. Once the controller frame is
   * gone, for example after the page navigates out of the site config, only
   * player listeners remain, none of them answers, and the send resolves with
   * no reply. Events have nothing to wait for, so that case is not an error.
   */
  fireAndForget?: boolean
}

function eventRelayOptions(options?: RpcOptions): RpcOptions {
  const { optional: _optional, ...rest } = options ?? {}
  return { ...rest, allowNoReply: true }
}

export function relayPassThrough<TRPCDef extends AnyRPCDef>(
  clientMethod: TabRPCClientMethod<TRPCDef>,
  { fireAndForget = false }: RelayPassThroughOptions = {}
): RRPServerHandler<TRPCDef> {
  return async (data, sender, setContext, options) => {
    // tab.index can be -1, which tabs.query rejects
    const tabIndex = sender.tab?.index === -1 ? undefined : sender.tab?.index

    let relayOptions = options
    if (fireAndForget) {
      relayOptions = eventRelayOptions(options)
    }

    const res = await clientMethod(data, relayOptions, {
      tabInfo: { windowId: sender.tab?.windowId, index: tabIndex },
      getTab: (tabs) => {
        const tab = tabs.find((tab) => tab.id === sender.tab?.id)
        if (!tab) {
          throw new RpcException('Tab not found')
        }
        return tab
      },
    })
    setContext(res.context)
    return res.data
  }
}
