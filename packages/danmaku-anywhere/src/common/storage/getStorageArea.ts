import { platform } from '@/common/platform/platform'

export type ExtStorageType = 'local' | 'sync' | 'session'

export function getStorageArea(storageType: ExtStorageType) {
  return platform.storage[storageType]
}
