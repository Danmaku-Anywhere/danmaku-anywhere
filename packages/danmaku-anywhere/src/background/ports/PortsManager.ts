import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'
import { inject, injectable } from 'inversify'
import { setupContentPing } from '@/background/ports/contentPing'
import { setupExtractMedia } from '@/background/ports/mediaExtraction'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import { ScraperBrowserSymbol } from '@/common/platform/scraperBrowser'

@injectable('Singleton')
export class PortsManager {
  constructor(
    @inject(ExtensionRuntimeApiSymbol)
    private readonly runtime: ExtensionRuntimeApi,
    @inject(ScraperBrowserSymbol) private readonly browser: ScraperBrowser
  ) {}

  setup() {
    setupExtractMedia(this.runtime, this.browser)
    setupContentPing(this.runtime)
  }
}
