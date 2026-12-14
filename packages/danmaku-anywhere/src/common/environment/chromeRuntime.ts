import {
  contentPlatform,
  hasExtensionRuntime,
} from '@/common/platform/platform'

export const connectRuntimePort = (name: string) => {
  if (!hasExtensionRuntime()) {
    return null
  }

  return contentPlatform.runtime.connect({ name })
}
