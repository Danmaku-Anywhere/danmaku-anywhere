import { configureApiStore } from '@danmaku-anywhere/backend-sdk'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { platform } from '@/common/platform/platform'
import { container } from '../ioc'

export const generateId = () => {
  platform.runtime.onInstalled.addListener(async () => {
    const _generateId = async () => {
      const extensionOptionsService = container.get(ExtensionOptionsService)
      const { id } = await extensionOptionsService.get()
      if (id) {
        return id
      }

      const newId = crypto.randomUUID()
      await extensionOptionsService.update({ id: newId })

      return newId
    }

    const id = await _generateId()

    if (id) {
      configureApiStore({ daId: id })
      return
    }
  })
}
