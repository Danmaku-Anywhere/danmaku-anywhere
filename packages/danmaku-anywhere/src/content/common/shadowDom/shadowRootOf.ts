import type { DomApi } from '@/common/platform/DomApi'
import { platform } from '@/common/platform/platform'

type FirefoxElement = Element & {
  openOrClosedShadowRoot?: ShadowRoot | null
}

export type ShadowRootOpener = (host: Element) => ShadowRoot | null

/**
 * The host's shadow root, open or closed. Closed roots are only reachable from
 * an extension content script: through chrome.dom in Chrome and through
 * Element.openOrClosedShadowRoot in Firefox. Anywhere else this only sees open
 * roots, the same as host.shadowRoot.
 */
export function openShadowRoot(
  dom: DomApi | undefined,
  host: Element
): ShadowRoot | null {
  if (host.shadowRoot) {
    return host.shadowRoot
  }
  const firefoxHost = host as FirefoxElement
  if ('openOrClosedShadowRoot' in firefoxHost) {
    return firefoxHost.openOrClosedShadowRoot ?? null
  }
  if (dom?.openOrClosedShadowRoot && host instanceof HTMLElement) {
    return dom.openOrClosedShadowRoot(host)
  }
  return null
}

export function shadowRootOf(host: Element): ShadowRoot | null {
  return openShadowRoot(platform.dom, host)
}
