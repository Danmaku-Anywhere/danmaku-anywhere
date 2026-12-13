import type { WindowsApi } from '@/common/platform/WindowsApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeWindowsApi extends WindowsApi {
  created: chrome.windows.CreateData[]
  onFocusChanged: FakeEvent<(windowId: number) => void>
}

export function createFakeWindowsApi(): FakeWindowsApi {
  const created: chrome.windows.CreateData[] = []
  return {
    created,
    create: async (createData) => {
      created.push(createData)
      return undefined
    },
    onFocusChanged: createFakeEvent(),
  }
}
