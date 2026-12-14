import type { WindowsApi } from '@/common/platform/WindowsApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeWindowsApi extends WindowsApi {
  onFocusChanged: FakeEvent<(windowId: number) => void>
}

export function createFakeWindowsApi(): FakeWindowsApi {
  return {
    create: async () => undefined,
    remove: async () => undefined,
    onFocusChanged: createFakeEvent(),
  }
}
