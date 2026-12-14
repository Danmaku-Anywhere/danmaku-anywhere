import type { ScraperBrowser } from '@danmaku-anywhere/web-scraper'

export type HeadersReceivedOptions =
  `${chrome.webRequest.OnHeadersReceivedOptions}`

export type HeadersReceivedListener = (
  details: chrome.webRequest.OnHeadersReceivedDetails
) => chrome.webRequest.BlockingResponse | undefined

type ScraperWebRequest = ScraperBrowser['webRequest']

export interface WebRequestApi extends ScraperWebRequest {
  readonly onHeadersReceived: {
    addListener(
      listener: HeadersReceivedListener,
      filter: chrome.webRequest.RequestFilter,
      extraInfoSpec?: HeadersReceivedOptions[]
    ): void
    removeListener(listener: HeadersReceivedListener): void
  }
}
