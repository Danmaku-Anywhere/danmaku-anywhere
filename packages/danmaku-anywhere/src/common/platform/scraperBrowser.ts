import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'

export const scraperBrowser: ScraperBrowser = {
  get tabs() {
    return chrome.tabs
  },
  get windows() {
    return chrome.windows
  },
  get webNavigation() {
    return chrome.webNavigation
  },
  get webRequest() {
    return chrome.webRequest
  },
  get scripting() {
    return chrome.scripting
  },
}
