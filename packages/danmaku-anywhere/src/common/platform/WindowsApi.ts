import type { PlatformEvent } from './PlatformEvent'

export interface WindowsApi {
  create(
    createData: chrome.windows.CreateData
  ): Promise<chrome.windows.Window | undefined>
  readonly onFocusChanged: PlatformEvent<(windowId: number) => void>
}

export const WindowsApiSymbol = Symbol.for('WindowsApi')
