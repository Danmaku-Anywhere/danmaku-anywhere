import { describe, expect, it } from 'vitest'
import type { DomApi } from '@/common/platform/DomApi'
import { openShadowRoot } from './shadowRootOf'

describe('openShadowRoot', () => {
  it('returns an open root directly', () => {
    const host = document.createElement('div')
    const root = host.attachShadow({ mode: 'open' })
    expect(openShadowRoot(undefined, host)).toBe(root)
  })

  it('returns null for an element without a root', () => {
    expect(openShadowRoot(undefined, document.createElement('div'))).toBeNull()
  })

  it('opens a closed root through chrome.dom', () => {
    const host = document.createElement('div')
    const root = host.attachShadow({ mode: 'closed' })
    const dom: DomApi = {
      openOrClosedShadowRoot: (element) => (element === host ? root : null),
    }

    expect(openShadowRoot(dom, host)).toBe(root)
  })

  it('sees only open roots without chrome.dom', () => {
    const host = document.createElement('div')
    host.attachShadow({ mode: 'closed' })

    expect(openShadowRoot({}, host)).toBeNull()
  })

  it("reads Firefox's openOrClosedShadowRoot property when the element has it", () => {
    const host = document.createElement('div')
    const root = host.attachShadow({ mode: 'closed' })
    Object.defineProperty(host, 'openOrClosedShadowRoot', {
      get: () => root,
    })

    expect(openShadowRoot(undefined, host)).toBe(root)
  })

  it('returns null when the Firefox property says there is no root', () => {
    const host = document.createElement('div')
    Object.defineProperty(host, 'openOrClosedShadowRoot', {
      get: () => null,
    })

    expect(openShadowRoot(undefined, host)).toBeNull()
  })
})
