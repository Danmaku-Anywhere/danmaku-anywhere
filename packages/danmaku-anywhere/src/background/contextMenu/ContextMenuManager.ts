import { inject, injectable } from 'inversify'
import { match } from 'ts-pattern'
import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import {
  matchedConfigByTabId,
  rebuildDynamicMenus,
  rebuildDynamicMenusForActiveTab,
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
    chrome.runtime.onInstalled.addListener(() => {
      void tryCatch(rebuildDynamicMenusForActiveTab)
    })

    this.mountConfigService.options.onChange(() => {
      void tryCatch(rebuildDynamicMenusForActiveTab)
    })

    chrome.contextMenus.onClicked.addListener(async (info, tab) => {
      if (!tab) {
        return
      }
      const { url: tabUrl, id: tabId } = tab
      if (!tabUrl || !tabId) {
        return
      }
      match(info.menuItemId)
        .with(ContextMenuId.ADD_CONFIG, async () => {
          try {
            await this.mountConfigService.createByUrl(tabUrl)
          } catch (e) {
            this.logger.error('Create mount config failed', e)
            void tryCatch(() => rebuildDynamicMenus(tabId, tabUrl))
          }
        })
        .with(ContextMenuId.TOGGLE_CONFIG, async () => {
          const matched = matchedConfigByTabId.get(tabId)
          if (!matched) {
            return
          }
          const { id, enabled } = matched
          await this.mountConfigService.update(id, { enabled: !enabled })
          // MountConfigTabReloader reloads tabs for a newly enabled config, but
          // nothing tears down the content script when one is disabled.
          if (enabled) {
            void chrome.tabs.reload(tabId)
          }
        })
        .run()
    })

    chrome.tabs.onActivated.addListener(async ({ tabId }) => {
      void tryCatch(async () => {
        const tab = await chrome.tabs.get(tabId)
        if (tab.url) {
          await rebuildDynamicMenus(tabId, tab.url)
        }
      })
    })

    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      void tryCatch(async () => {
        // Only react when URL changes or the active tab finishes loading
        if (changeInfo.url || changeInfo.status === 'complete') {
          if (tab.active && tab.url) {
            await rebuildDynamicMenus(tabId, tab.url)
          }
        }
      })
    })
  }
}
