import { IS_CHROME_RUNTIME_AVAILABLE } from '@/common/environment/chromeRuntime'
import { platform } from '@/common/platform/platform'
import { getStandaloneStorageArea } from '@/common/standalone/standaloneStorage'

export type ExtStorageType = 'local' | 'sync' | 'session'

export const getStorageArea = (storageType: ExtStorageType) => {
  if (IS_CHROME_RUNTIME_AVAILABLE && platform.storage?.[storageType]) {
    return platform.storage[storageType]
  }

  return getStandaloneStorageArea(storageType)
}
