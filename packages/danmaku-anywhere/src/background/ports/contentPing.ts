import { platform } from '@/common/platform/platform'
import { portNames } from '@/common/ports/portNames'

export const setupContentPing = () => {
  platform.runtime.onConnect.addListener((port) => {
    if (port.name !== portNames.contentPing) {
      return
    }
    // don't need to listen for messages, just keep the port open
  })
}
