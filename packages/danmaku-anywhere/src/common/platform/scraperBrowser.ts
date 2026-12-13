import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'
import { platform } from './platform'

export const ScraperBrowserSymbol = Symbol.for('ScraperBrowser')

export const scraperBrowser: ScraperBrowser = {
  get tabs() {
    return platform.tabs
  },
  get windows() {
    return platform.windows
  },
  get webNavigation() {
    return platform.webNavigation
  },
  get webRequest() {
    const webRequest = platform.webRequest
    if (!webRequest) {
      throw new Error('webRequest is not available in this browser')
    }
    return webRequest
  },
  get scripting() {
    return platform.scripting
  },
}
