import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { HotkeyBinding } from './HotkeyBinding'

let root: Root
let toggled: number

beforeEach(async () => {
  toggled = 0
  root = createRoot(document.createElement('div'))
  await act(async () => {
    root.render(
      <HotkeyBinding
        hotkey="shift+p"
        action={() => {
          toggled += 1
        }}
        icon={() => null}
        label={() => null}
      />
    )
  })
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
})

function press(repeat: boolean) {
  document.body.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'P',
      code: 'KeyP',
      shiftKey: true,
      repeat,
      bubbles: true,
    })
  )
}

it('runs once while the shortcut is held and again on the next press', () => {
  press(false)
  press(true)
  press(true)
  expect(toggled).toBe(1)

  press(false)
  expect(toggled).toBe(2)
})
