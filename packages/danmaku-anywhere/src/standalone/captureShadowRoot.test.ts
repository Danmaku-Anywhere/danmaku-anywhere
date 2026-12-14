import { afterEach, describe, expect, it } from 'vitest'
import { captureShadowRoot } from './captureShadowRoot'

const originalAttachShadow = Element.prototype.attachShadow

afterEach(() => {
  Element.prototype.attachShadow = originalAttachShadow
  document.body.replaceChildren()
})

describe('captureShadowRoot', () => {
  it('keeps the closed shadow root of the host with the given id', () => {
    const playerRoot = captureShadowRoot('player-host')
    const other = document.createElement('div')
    other.attachShadow({ mode: 'closed' })
    const host = document.createElement('div')
    host.id = 'player-host'
    const root = host.attachShadow({ mode: 'closed' })
    root.innerHTML = '<span class="da-danmaku">hi</span>'

    expect(host.shadowRoot).toBeNull()
    expect(playerRoot()).toBe(root)
    expect(playerRoot()?.querySelectorAll('.da-danmaku')).toHaveLength(1)
  })

  it('has nothing before the host attaches its root', () => {
    const playerRoot = captureShadowRoot('player-host')

    expect(playerRoot()).toBeNull()
  })
})
