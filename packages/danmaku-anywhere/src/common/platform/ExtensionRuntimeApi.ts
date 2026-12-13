import type { PlatformEvent } from './PlatformEvent'

export type RuntimeMessageListener = Parameters<
  typeof chrome.runtime.onMessage.addListener
>[0]

export type RuntimeMessageEvent = PlatformEvent<RuntimeMessageListener>

export type InstalledListener = (
  details: chrome.runtime.InstalledDetails
) => void

export interface ExtensionRuntimeApi {
  readonly id: string
  getURL(path: string): string
  getManifest(): chrome.runtime.Manifest
  getPlatformInfo(): Promise<chrome.runtime.PlatformInfo>
  reload(): void
  readonly onInstalled: PlatformEvent<InstalledListener>
  readonly onStartup: PlatformEvent<() => void>
  readonly onConnect: PlatformEvent<(port: chrome.runtime.Port) => void>
  readonly onMessage: RuntimeMessageEvent
  readonly onMessageExternal: RuntimeMessageEvent
}

export const ExtensionRuntimeApiSymbol = Symbol.for('ExtensionRuntimeApi')
