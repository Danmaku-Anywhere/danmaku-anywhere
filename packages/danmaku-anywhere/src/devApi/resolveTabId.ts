import { platform } from '@/common/platform/platform'

export async function resolveTabId(
  tabId?: number
): Promise<number | undefined> {
  if (tabId !== undefined) {
    return tabId
  }
  const [tab] = await platform.tabs.query({ active: true, currentWindow: true })
  return tab?.id
}
