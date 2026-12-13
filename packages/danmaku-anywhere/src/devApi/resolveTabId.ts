import type { TabsApi } from '@/common/platform/TabsApi'

export async function resolveTabId(
  tabs: TabsApi,
  tabId?: number
): Promise<number | undefined> {
  if (tabId !== undefined) {
    return tabId
  }
  const [tab] = await tabs.query({ active: true, currentWindow: true })
  return tab?.id
}
