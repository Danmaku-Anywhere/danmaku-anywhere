import { inject, injectable } from 'inversify'
import { ContextMenuId } from '@/background/contextMenu/contextMenuId'
import {
  findMatchingConfig,
  rebuildDynamicMenus,
} from '@/background/contextMenu/rebuildDynamicMenus'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'

import {
  type ContextMenusApi,
  ContextMenusApiSymbol,
} from '@/common/platform/ContextMenusApi'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import { type I18nApi, I18nApiSymbol } from '@/common/platform/I18nApi'
import { type WindowsApi, WindowsApiSymbol } from '@/common/platform/WindowsApi'
import { tryCatch } from '@/common/utils/tryCatch'

@injectable('Singleton')
export class ContextMenuManager {
  private logger: ILogger

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(TabsApiSymbol) private tabs: TabsApi,
    @inject(LoggerSymbol) logger: ILogger,
    @inject(ExtensionRuntimeApiSymbol)
    private readonly runtime: ExtensionRuntimeApi,
    @inject(WindowsApiSymbol) private readonly windows: WindowsApi,
    @inject(ContextMenusApiSymbol)
    private readonly contextMenus: ContextMenusApi,
    @inject(I18nApiSymbol) private readonly i18n: I18nApi
  ) {
    this.logger = logger.sub('[ContextMenuManager]')
  }

  setup() {
    const rebuild = () => {
      void tryCatch(() =>
        rebuildDynamicMenus({
          mountConfigService: this.mountConfigService,
          tabs: this.tabs,
          contextMenus: this.contextMenus,
          i18n: this.i18n,
        })
      )
    }

    this.runtime.onInstalled.addListener(rebuild)
    this.mountConfigService.options.onChange(rebuild)
    this.tabs.onActivated.addListener(rebuild)
    this.windows.onFocusChanged.addListener(rebuild)
    this.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
      if (tab.active && (changeInfo.url || changeInfo.status === 'complete')) {
        rebuild()
      }
    })

    this.contextMenus.onClicked.addListener(async (info, tab) => {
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
