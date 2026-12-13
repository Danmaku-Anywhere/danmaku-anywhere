import { hasExtensionRuntime, platform } from '@/common/platform/platform'

export const IS_CHROME_RUNTIME_AVAILABLE = hasExtensionRuntime()

export const connectRuntimePort = (name: string) => {
  if (!IS_CHROME_RUNTIME_AVAILABLE) {
    return null
  }

  return platform.runtime.connect({ name })
}
