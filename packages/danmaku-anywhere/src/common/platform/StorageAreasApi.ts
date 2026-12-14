import type { PlatformEvent } from './PlatformEvent'

export type StorageChanges = Record<string, chrome.storage.StorageChange>

export type StorageKeys = string | string[] | Record<string, unknown> | null

export interface StorageAreaApi {
  get(keys?: StorageKeys): Promise<Record<string, unknown>>
  set(items: Record<string, unknown>): Promise<void>
  remove(keys: string | string[]): Promise<void>
  clear(): Promise<void>
  readonly onChanged: PlatformEvent<(changes: StorageChanges) => void>
}

export interface StorageAreasApi {
  readonly local: StorageAreaApi
  readonly sync: StorageAreaApi
  readonly session: StorageAreaApi
}

// Content scripts only get storage.session after setAccessLevel opens it.
// Chrome still defines the property there and rejects calls; Firefox leaves it
// undefined.
export interface ContentStorageAreasApi {
  readonly local: StorageAreaApi
  readonly sync: StorageAreaApi
  readonly session?: StorageAreaApi
}

export type ExtStorageType = keyof StorageAreasApi
