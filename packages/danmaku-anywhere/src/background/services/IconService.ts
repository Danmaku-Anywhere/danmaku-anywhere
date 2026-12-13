import { inject, injectable } from 'inversify'
import { drawMountedIcon } from '@/background/services/mountedIcon'
import { UpgradeFailureBadge } from '@/background/syncOptions/UpgradeFailureBadge'
import { type ActionApi, ActionApiSymbol } from '@/common/platform/ActionApi'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import { invariant, isServiceWorker } from '@/common/utils/utils'

@injectable('Singleton')
export class IconService {
  private mountedIcon?: Promise<Record<number, ImageData>>

  constructor(
    @inject(UpgradeFailureBadge)
    private readonly upgradeFailureBadge: UpgradeFailureBadge,
    @inject(ActionApiSymbol) private readonly action: ActionApi,
    @inject(ExtensionRuntimeApiSymbol)
    private readonly runtime: ExtensionRuntimeApi
  ) {
    invariant(
      isServiceWorker(),
      'IconService is only available in service worker'
    )
  }

  async setActive(tabId: number) {
    await this.setBadgeText('', tabId)
    await this.action.setIcon({
      imageData: await this.getMountedIcon(),
      tabId,
    })
  }

  async setUnavailable(tabId: number) {
    await this.setBadgeText('', tabId)
    await this.action.setIcon({ path: 'grey_32.png', tabId })
  }

  async setNormal(tabId: number) {
    await this.setBadgeText('', tabId)
    await this.action.setIcon({ path: 'normal_32.png', tabId })
  }

  private getMountedIcon() {
    if (!this.mountedIcon) {
      this.mountedIcon = drawMountedIcon(this.runtime).catch(
        (error: unknown) => {
          this.mountedIcon = undefined
          throw error
        }
      )
    }
    return this.mountedIcon
  }

  private async setBadgeText(text: string, tabId: number) {
    if (this.upgradeFailureBadge.isShowing()) {
      return
    }
    await this.action.setBadgeText({ text, tabId })
  }
}
