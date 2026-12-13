import type { RuntimeMessageEvent } from './platform'
import type { PlatformEvent } from './PlatformEvent'

export type InstalledListener = (
  details: chrome.runtime.InstalledDetails
) => void

export interface ExtensionRuntimeApi {
  getURL(path: string): string
  getManifest(): chrome.runtime.Manifest
  getPlatformInfo(): Promise<chrome.runtime.PlatformInfo>
  reload(): void
  readonly onInstalled: PlatformEvent<InstalledListener>
  readonly onStartup: PlatformEvent<() => void>
  readonly onMessage: RuntimeMessageEvent
  readonly onMessageExternal: RuntimeMessageEvent
}

export const ExtensionRuntimeApiSymbol = Symbol.for('ExtensionRuntimeApi')
