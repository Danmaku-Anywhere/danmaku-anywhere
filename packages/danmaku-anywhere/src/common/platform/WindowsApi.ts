import type { PlatformEvent } from './PlatformEvent'

export interface WindowsApi {
  create(
    createData: chrome.windows.CreateData
  ): Promise<chrome.windows.Window | undefined>
  remove(windowId: number): Promise<void>
  readonly onFocusChanged: PlatformEvent<(windowId: number) => void>
}
