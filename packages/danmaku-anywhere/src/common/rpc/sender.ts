import { platform } from '@/common/platform/platform'
import type { TabsApi } from '@/common/platform/TabsApi'
import { resolveTargetTab } from '@/common/rpc/targetTab'
import type { RPCPayload, RPCResponse } from '@/common/rpc/types'
import { RpcException } from '@/common/rpc/types'

type ChromeSender = <TInput, TOutput>(
  payload: RPCPayload<TInput>
) => Promise<RPCResponse<TOutput>>

export const chromeSender: ChromeSender = async <TInput, TOutput>(
  payload: RPCPayload<TInput>
) => {
  const res = (await platform.runtime.sendMessage(
    payload
  )) as RPCResponse<TOutput>

  if (platform.runtime.lastError) {
    throw new RpcException(
      platform.runtime.lastError.message ?? 'Unknown lastError'
    )
  }

  return res
}

type TabMessenger = Pick<TabsApi, 'query' | 'sendMessage'>

type ResolveTargetTab = () => Promise<chrome.tabs.Tab | undefined>

async function findTab(
  tabs: TabMessenger,
  resolveTarget: ResolveTargetTab,
  tabInfo?: chrome.tabs.QueryInfo,
  getTab?: (tabs: chrome.tabs.Tab[]) => chrome.tabs.Tab
): Promise<chrome.tabs.Tab | undefined> {
  if (!tabInfo && !getTab) {
    return resolveTarget()
  }
  const found = await tabs.query(
    tabInfo ?? { active: true, currentWindow: true }
  )
  return getTab ? getTab(found) : found[0]
}

export async function sendToTab<TInput, TOutput>(
  tabs: TabMessenger,
  resolveTarget: ResolveTargetTab,
  payload: RPCPayload<TInput>,
  tabInfo?: chrome.tabs.QueryInfo,
  getTab?: (tabs: chrome.tabs.Tab[]) => chrome.tabs.Tab
): Promise<RPCResponse<TOutput>> {
  const tab = await findTab(tabs, resolveTarget, tabInfo, getTab)

  if (!tab) {
    throw new RpcException('No matching tab found')
  }

  try {
    return (await tabs.sendMessage(
      tab.id as number,
      payload
    )) as RPCResponse<TOutput>
  } catch (e) {
    if (e instanceof Error) {
      throw new RpcException(e.message)
    }
    throw new RpcException('Unknown error occurred when sending message to tab')
  }
}

type TabSender = <TInput, TOutput>(
  payload: RPCPayload<TInput>,
  tabInfoParam?: chrome.tabs.QueryInfo,
  getTab?: (tabs: chrome.tabs.Tab[]) => chrome.tabs.Tab
) => Promise<RPCResponse<TOutput>>

export const tabSender: TabSender = (payload, tabInfoParam, getTab) => {
  return sendToTab(
    platform.tabs,
    resolveTargetTab,
    payload,
    tabInfoParam,
    getTab
  )
}
