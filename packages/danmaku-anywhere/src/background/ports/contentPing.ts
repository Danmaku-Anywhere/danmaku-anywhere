import type { ExtensionRuntimeApi } from '@/common/platform/ExtensionRuntimeApi'
import { portNames } from '@/common/ports/portNames'

export function setupContentPing(runtime: ExtensionRuntimeApi) {
  runtime.onConnect.addListener((port) => {
    if (port.name !== portNames.contentPing) {
      return
    }
    // don't need to listen for messages, just keep the port open
  })
}
