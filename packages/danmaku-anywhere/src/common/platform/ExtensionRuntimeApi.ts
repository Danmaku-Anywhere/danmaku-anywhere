import type { PlatformEvent } from './PlatformEvent'

export type RuntimeMessageListener = Parameters<
  typeof chrome.runtime.onMessage.addListener
>[0]

export type RuntimeMessageEvent = PlatformEvent<RuntimeMessageListener>

type PortMessage = Parameters<
  Parameters<chrome.runtime.Port['onMessage']['addListener']>[0]
>[0]

export interface PlatformPort {
  readonly name: string
  readonly sender?: chrome.runtime.MessageSender
  postMessage(message: unknown): void
  disconnect(): void
  readonly onMessage: PlatformEvent<
    (message: PortMessage, port: PlatformPort) => void
  >
  readonly onDisconnect: PlatformEvent<(port: PlatformPort) => void>
}

export type InstalledListener = (
  details: chrome.runtime.InstalledDetails
) => void

export interface ExtensionRuntimeApi {
  readonly id: string
  readonly lastError?: chrome.runtime.LastError
  readonly getBackgroundPage?: unknown
  sendMessage(message: unknown): Promise<unknown>
  connect(connectInfo: chrome.runtime.ConnectInfo): PlatformPort
  getURL(path: string): string
  getManifest(): chrome.runtime.Manifest
  getPlatformInfo(): Promise<chrome.runtime.PlatformInfo>
  reload(): void
  readonly onInstalled: PlatformEvent<InstalledListener>
  readonly onStartup: PlatformEvent<() => void>
  readonly onConnect: PlatformEvent<(port: PlatformPort) => void>
  readonly onMessage: RuntimeMessageEvent
  readonly onMessageExternal: RuntimeMessageEvent
}
