import { inject, injectable } from 'inversify'
import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import {
  findMatchingConfig,
  rebuildDynamicMenus,
} from '@/background/contextMenu/rebuildDynamicMenus'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { MountConfigService } from '@/common/options/mountConfig/service'

import { tryCatch } from '@/common/utils/tryCatch'

@injectable('Singleton')
export class ContextMenuManager {
  private logger: ILogger

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[ContextMenuManager]')
  }

  setup() {
    const rebuild = () => {
      void tryCatch(() => rebuildDynamicMenus(this.mountConfigService))
    }

    chrome.runtime.onInstalled.addListener(rebuild)
    this.mountConfigService.options.onChange(rebuild)
    chrome.tabs.onActivated.addListener(rebuild)
    chrome.windows.onFocusChanged.addListener(rebuild)
    chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
      if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
        rebuild()
      }
    })

    chrome.contextMenus.onClicked.addListener(async (info, tab) => {
      if (info.menuItemId !== ContextMenuId.TOGGLE_SITE) {
        return
      }
      if (tab?.id === undefined || !tab.url) {
        return
      }
      try {
        await this.toggleSite(tab.id, tab.url)
      } catch (e) {
        this.logger.error('Toggle site from context menu failed', e)
      }
      // Chrome flips the checkbox on click, so redraw it from storage in case
      // nothing changed.
      rebuild()
    })
  }

  async toggleSite(tabId: number, url: string) {
    const configs = await this.mountConfigService.getAll()
    const matched = findMatchingConfig(configs, url)
    if (!matched) {
      await this.mountConfigService.createByUrl(url)
      return
    }
    await this.mountConfigService.update(matched.id, {
      enabled: !matched.enabled,
    })
    // MountConfigTabReloader reloads tabs for a newly enabled config, but
    // nothing tears down the content script when one is disabled.
    if (matched.enabled) {
      void chrome.tabs.reload(tabId)
    }
  }
}
