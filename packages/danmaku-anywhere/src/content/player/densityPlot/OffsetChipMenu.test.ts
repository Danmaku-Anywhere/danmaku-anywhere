import { afterEach, describe, expect, it, vi } from 'vitest'
import { OffsetChipMenu } from '@/content/player/densityPlot/OffsetChipMenu'

function setup(mode: ShadowRootMode) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const root = host.attachShadow({ mode })
  const parent = document.createElement('div')
  const anchor = document.createElement('div')
  const options = document.createElement('button')
  anchor.appendChild(options)
  parent.appendChild(anchor)
  root.appendChild(parent)
  const onClose = vi.fn()
  const menu = new OffsetChipMenu(parent, onClose)
  const onSelect = vi.fn()
  menu.open(anchor, 'left', 'Options', [
    { label: 'Reset', onSelect },
    'separator',
    { label: 'Hide', onSelect: vi.fn() },
  ])
  const items = [
    ...parent.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
  ]
  return { menu, anchor, parent, options, items, onSelect }
}

function press(target: EventTarget, type = 'pointerdown', button = 0) {
  const event = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    composed: true,
    button,
  })
  target.dispatchEvent(event)
  return event
}

function key(target: EventTarget, name: string) {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key: name, bubbles: true, composed: true })
  )
}

describe.each<ShadowRootMode>(['closed', 'open'])(
  'OffsetChipMenu in a %s shadow root',
  (mode) => {
    afterEach(() => {
      document.body.replaceChildren()
    })

    it('stays open for a press on its own item, and runs it on click', () => {
      const { menu, items, onSelect } = setup(mode)
      press(items[0])
      expect(menu.isOpen()).toBe(true)
      items[0].click()
      expect(onSelect).toHaveBeenCalledOnce()
      expect(menu.isOpen()).toBe(false)
    })

    it('stays open for a press on the chip it belongs to', () => {
      const { menu, options } = setup(mode)
      press(options)
      press(options, 'contextmenu')
      expect(menu.isOpen()).toBe(true)
    })

    it('closes on a press elsewhere on the page', () => {
      const { menu } = setup(mode)
      press(document.body)
      expect(menu.isOpen()).toBe(false)
    })

    it('leaves a right press on the page to its contextmenu, then closes', () => {
      const { menu } = setup(mode)
      press(document.body, 'pointerdown', 2)
      expect(menu.isOpen()).toBe(true)
      press(document.body, 'contextmenu')
      expect(menu.isOpen()).toBe(false)
    })

    it('closes on Escape and on Tab, and stops listening once closed', () => {
      const { menu, items } = setup(mode)
      items[0].focus()
      key(items[0], 'Tab')
      expect(menu.isOpen()).toBe(false)

      const again = setup(mode)
      key(again.items[0], 'Escape')
      expect(again.menu.isOpen()).toBe(false)
      const arrow = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      })
      document.body.dispatchEvent(arrow)
      expect(arrow.defaultPrevented).toBe(false)
    })

    it('stays open while a number is stepped, and shows the new one', () => {
      const { menu, anchor, parent } = setup(mode)
      let value = 0
      menu.open(anchor, 'left', 'Options', [
        {
          kind: 'stepper',
          label: 'Overlap',
          lessLabel: 'Less',
          moreLabel: 'More',
          value: () => ({ text: `${value}s`, atMin: value === 0 }),
          onStep: (step) => {
            value += step
          },
        },
      ])
      const row = parent.querySelector('[role="group"]')
      const [less, more] = row?.querySelectorAll('button') ?? []
      expect(less.getAttribute('aria-disabled')).toBe('true')
      less.click()
      expect(value).toBe(0)

      more.click()
      more.click()
      menu.refresh()
      expect(menu.isOpen()).toBe(true)
      expect(row?.textContent).toContain('2s')

      less.click()
      menu.refresh()
      expect(row?.textContent).toContain('1s')
    })
  }
)
