import { hasExtensionRuntime, platform } from '@/common/platform/platform'

export const connectRuntimePort = (name: string) => {
  if (!hasExtensionRuntime()) {
    return null
  }

  return platform.runtime.connect({ name })
}
