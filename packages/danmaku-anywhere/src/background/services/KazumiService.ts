import type {
  KazumiChapterResult,
  KazumiPolicy,
  KazumiSearchResult,
} from '@danmaku-anywhere/extension-protocol'
import {
  type KazumiApiOptions,
  kazumiGetChapters,
  kazumiSearch,
  type ScraperBrowser,
} from '@danmaku-anywhere/web-scraper'
import { inject, injectable } from 'inversify'
import { setSessionHeader } from '@/background/netRequest/setSessionHeader'
import { ScraperBrowserSymbol } from '@/common/platform/scraperBrowser'

const apiOptions: KazumiApiOptions = { setSessionHeader }

@injectable('Singleton')
export class KazumiService {
  constructor(
    @inject(ScraperBrowserSymbol) private readonly browser: ScraperBrowser
  ) {}

  async searchContent(
    keyword: string,
    policy: KazumiPolicy
  ): Promise<KazumiSearchResult[]> {
    return kazumiSearch(this.browser, keyword, policy, apiOptions)
  }

  async getChapters(
    contentUrl: string,
    policy: KazumiPolicy
  ): Promise<KazumiChapterResult[][]> {
    return kazumiGetChapters(this.browser, contentUrl, policy, apiOptions)
  }
}
