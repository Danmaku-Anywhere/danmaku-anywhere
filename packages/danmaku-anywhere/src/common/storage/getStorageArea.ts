import { platform } from '@/common/platform/platform'
import type {
  StorageAreaApi,
  StorageAreasApi,
} from '@/common/platform/StorageAreasApi'

export type ExtStorageType = 'local' | 'sync' | 'session'

export function selectStorageArea(
  areas: StorageAreasApi,
  storageType: ExtStorageType
): StorageAreaApi {
  const area = areas[storageType]
  if (!area) {
    throw new Error(`chrome.storage.${storageType} is not available`)
  }
  return area
}

export function getStorageArea(storageType: ExtStorageType): StorageAreaApi {
  return selectStorageArea(platform.storage, storageType)
}
