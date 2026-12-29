import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { useHotkeys } from 'react-hotkeys-hook'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { HotkeyInput } from './HotkeyInput'

/**
 * A recorded shortcut has to fire when the same keys are pressed again.
 * Records a key press in the input, binds the result the way the content
 * script does, and presses the same keys on the page.
 */

interface KeyPress extends KeyboardEventInit {
  key: string
  code: string
}

let root: Root
let container: HTMLElement

function press(target: EventTarget, init: KeyPress) {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', {
        ...init,
        bubbles: true,
        cancelable: true,
      })
    )
  })
}

function record(init: KeyPress) {
  let recorded = ''
  act(() => {
    root.render(
      <HotkeyInput
        onKeyChange={(key) => {
          recorded = key
        }}
      />
    )
  })
  act(() => {
    container.querySelector('button')?.click()
  })
  const input = container.querySelector('input')
  if (!input) {
    throw new Error('the shortcut field is not open')
  }
  press(input, init)
  return recorded
}

function firesOn(hotkey: string, init: KeyPress) {
  let fired = 0
  function Binding() {
    useHotkeys(hotkey, () => {
      fired += 1
    })
    return null
  }
  act(() => {
    root.render(<Binding />)
  })
  press(document.body, init)
  return fired === 1
}

describe('HotkeyInput', () => {
  beforeEach(() => {
    Reflect.set(globalThis, 'IS_REACT_ACT_ENVIRONMENT', true)
    container = document.createElement('div')
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => {
      root.unmount()
    })
    container.remove()
  })

  it.each<[string, KeyPress]>([
    ['a letter', { key: 'k', code: 'KeyK' }],
    ['Shift and a letter', { key: 'B', code: 'KeyB', shiftKey: true }],
    ['Option and a letter on a Mac', { key: '˚', code: 'KeyK', altKey: true }],
    ['Shift and a digit', { key: '!', code: 'Digit1', shiftKey: true }],
    ['Shift and plus', { key: '+', code: 'Equal', shiftKey: true }],
    ['Space', { key: ' ', code: 'Space' }],
    ['a comma', { key: ',', code: 'Comma' }],
    ['a bracket', { key: '[', code: 'BracketLeft' }],
    ['an arrow key', { key: 'ArrowLeft', code: 'ArrowLeft' }],
    ['a numpad key', { key: '+', code: 'NumpadAdd' }],
  ])('records %s as a shortcut that fires', (_name, init) => {
    expect(firesOn(record(init), init)).toBe(true)
  })

  it.each<KeyPress>([
    { key: 'Shift', code: 'ShiftLeft', shiftKey: true },
    { key: 'AltGraph', code: 'AltRight', ctrlKey: true, altKey: true },
  ])('waits for another key while only $key is held', (init) => {
    expect(record(init)).toBe('')
  })
})
