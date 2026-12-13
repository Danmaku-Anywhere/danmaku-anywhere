import { hasExtensionRuntime, platform } from '@/common/platform/platform'
import { getStandaloneStorageArea } from '@/common/standalone/standaloneStorage'

export type ExtStorageType = 'local' | 'sync' | 'session'

export const getStorageArea = (storageType: ExtStorageType) => {
  if (hasExtensionRuntime() && platform.storage?.[storageType]) {
    return platform.storage[storageType]
  }

  return getStandaloneStorageArea(storageType)
}
