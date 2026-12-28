import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CaptureKeypress } from './CaptureKeypress'

/**
 * Focusing the list as it appears lets the user type to filter it. When a
 * focused button has just opened the panel the list is in, the button keeps the
 * focus. Asserts which element has the focus once the list is rendered, inside
 * a shadow root as on a video page.
 */

let host: HTMLElement
let shadow: ShadowRoot
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  host = document.createElement('div')
  document.body.append(host)
  shadow = host.attachShadow({ mode: 'open' })
  const container = document.createElement('div')
  shadow.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.unstubAllGlobals()
})

function renderBeside(expanded: boolean) {
  const button = document.createElement('button')
  button.setAttribute('aria-expanded', String(expanded))
  shadow.append(button)
  button.focus()
  act(() => {
    root.render(
      <CaptureKeypress
        value=""
        onChange={() => undefined}
        autoFocus
        boxProps={{ id: 'list' }}
      />
    )
  })
  return button
}

describe('CaptureKeypress autoFocus', () => {
  it('takes the focus from another control', () => {
    renderBeside(false)

    expect(shadow.activeElement?.id).toBe('list')
  })

  it('leaves the focus on the button that opened the panel', () => {
    const button = renderBeside(true)

    expect(shadow.activeElement).toBe(button)
  })
})
