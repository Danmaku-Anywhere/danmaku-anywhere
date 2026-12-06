import type { TabRPCClientMethod } from '@/common/rpc/client'
import type { RRPServerHandler } from '@/common/rpc/server'
import type { AnyRPCDef, RpcOptions } from '@/common/rpc/types'
import { RpcException } from '@/common/rpc/types'

interface RelayPassThroughOptions {
  /**
   * The controller frame may already be gone when an event arrives, for
   * example after the page navigates out of the site config. Events have no
   * reply to wait for, so a missing receiver is not an error.
   */
  fireAndForget?: boolean
}

export function relayPassThrough<TRPCDef extends AnyRPCDef>(
  clientMethod: TabRPCClientMethod<TRPCDef>,
  { fireAndForget = false }: RelayPassThroughOptions = {}
): RRPServerHandler<TRPCDef> {
  return async (data, sender, setContext, options) => {
    // tab.index can be -1, which tabs.query rejects
    const tabIndex = sender.tab?.index === -1 ? undefined : sender.tab?.index

    let relayOptions: RpcOptions | undefined = options
    if (fireAndForget) {
      relayOptions = { ...options, optional: true }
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
