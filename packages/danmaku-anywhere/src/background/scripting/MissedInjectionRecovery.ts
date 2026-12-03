import { inject, injectable } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { matchUrl } from '@/common/utils/matchUrl'
import { tryCatch } from '@/common/utils/tryCatch'
import controllerScript from '@/content/controller?script'
import shadowHookScript from '@/content/shadowHook/index.iife?script'

// Runs in the page's main world. The shadow hook replaces attachShadow at
// document_start, so a native one at load means the registered scripts were
// not injected into this document.
function isAttachShadowNative(): boolean {
  return Function.prototype.toString
    .call(Element.prototype.attachShadow)
    .includes('[native code]')
}

/**
 * Right after the browser starts, Chrome can load the first pages before it
 * has loaded the extension's registered content scripts, so those pages get
 * neither the controller nor the shadow hook. This injects both into a page on
 * an enabled site when the registered ones did not run.
 */
@injectable('Singleton')
export class MissedInjectionRecovery {
  private logger: ILogger
  private readonly inFlight = new Set<number>()

  constructor(
    @inject(MountConfigService)
    private mountConfigService: MountConfigService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[MissedInjectionRecovery]')
  }

  setup() {
    chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
      if (changeInfo.status !== 'complete' || !tab.url) {
        return
      }
      void this.recover(tabId, tab.url)
    })
    void this.recoverOpenTabs()
  }

  // A page can finish loading while the worker is still starting, and its
  // completed update is then never delivered. Pages still loading are swept
  // too: executeScript waits for them to go idle.
  async recoverOpenTabs() {
    const tabs = await chrome.tabs.query({})
    await Promise.all(
      tabs.map((tab) => {
        if (tab.id === undefined || !tab.url) {
          return
        }
        return this.recover(tab.id, tab.url)
      })
    )
  }

  async recover(tabId: number, url: string) {
    if (this.inFlight.has(tabId)) {
      return
    }
    this.inFlight.add(tabId)
    const [, error] = await tryCatch(() => this.injectIfMissed(tabId, url))
    this.inFlight.delete(tabId)
    if (error) {
      this.logger.debug('Could not check the tab for missed scripts', error)
    }
  }

  private async injectIfMissed(tabId: number, url: string) {
    if (!(await this.isEnabledSite(url))) {
      return
    }
    const target = { tabId, frameIds: [0] }
    const [probe] = await chrome.scripting.executeScript({
      target,
      world: 'MAIN',
      func: isAttachShadowNative,
    })
    if (probe?.result !== true) {
      return
    }
    this.logger.info('Registered scripts did not run, injecting them', url)
    await chrome.scripting.executeScript({
      target,
      world: 'MAIN',
      files: [shadowHookScript],
    })
    await chrome.scripting.executeScript({
      target,
      world: 'ISOLATED',
      files: [controllerScript],
    })
  }

  private async isEnabledSite(url: string): Promise<boolean> {
    const configs = await this.mountConfigService.getAll()
    return configs.some((config) => {
      return (
        config.enabled &&
        config.patterns.some((pattern) => matchUrl(url, pattern))
      )
    })
  }
}
