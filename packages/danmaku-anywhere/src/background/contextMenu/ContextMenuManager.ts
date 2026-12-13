import { inject, injectable } from 'inversify'
import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import {
  findMatchingConfig,
  rebuildDynamicMenus,
} from '@/background/contextMenu/rebuildDynamicMenus'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'

import { platform } from '@/common/platform/platform'
import { tryCatch } from '@/common/utils/tryCatch'

@injectable('Singleton')
export class ContextMenuManager {
  private logger: ILogger

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[ContextMenuManager]')
  }

  setup() {
    const rebuild = () => {
      void tryCatch(() =>
        rebuildDynamicMenus(this.mountConfigService, this.tabs)
      )
    }

    platform.runtime.onInstalled.addListener(rebuild)
    this.mountConfigService.options.onChange(rebuild)
    this.tabs.onActivated.addListener(rebuild)
    platform.windows.onFocusChanged.addListener(rebuild)
    this.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
      if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
        rebuild()
      }
    })

    platform.contextMenus.onClicked.addListener(async (info, tab) => {
      if (info.menuItemId !== ContextMenuId.TOGGLE_SITE) {
        return
      }
      if (!tab?.url) {
        return
      }
      try {
        await this.toggleSite(tab.url)
      } catch (e) {
        this.logger.error('Toggle site from context menu failed', e)
      }
      // Chrome flips the checkbox on click, so redraw it from storage in case
      // nothing changed.
      rebuild()
    })
  }

  async toggleSite(url: string) {
    const configs = await this.mountConfigService.getAll()
    const matched = findMatchingConfig(configs, url)
    if (!matched) {
      await this.mountConfigService.createByUrl(url)
      return
    }
    await this.mountConfigService.update(matched.id, {
      enabled: !matched.enabled,
    })
  }
}
