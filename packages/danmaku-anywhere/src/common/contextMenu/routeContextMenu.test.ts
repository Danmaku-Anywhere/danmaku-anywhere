import { describe, expect, it } from 'vitest'
import { routeContextMenu } from '@/common/contextMenu/routeContextMenu'

function setup() {
  let open = false
  const menu = {
    isOpen: () => open,
    open: () => {
      open = true
    },
    close: () => {
      open = false
    },
  }
  const rightClick = () => {
    const event = new MouseEvent('contextmenu', { cancelable: true })
    routeContextMenu(event, menu)
    return event
  }
  return { menu, rightClick }
}

describe('routeContextMenu', () => {
  it('opens our menu in place of the browser menu', () => {
    const { menu, rightClick } = setup()
    const event = rightClick()
    expect(menu.isOpen()).toBe(true)
    expect(event.defaultPrevented).toBe(true)
  })

  it('closes our menu and lets the browser menu show on the second right-click', () => {
    const { menu, rightClick } = setup()
    rightClick()
    const event = rightClick()
    expect(menu.isOpen()).toBe(false)
    expect(event.defaultPrevented).toBe(false)
  })

  it('opens our menu again on the right-click after that', () => {
    const { menu, rightClick } = setup()
    rightClick()
    rightClick()
    const event = rightClick()
    expect(menu.isOpen()).toBe(true)
    expect(event.defaultPrevented).toBe(true)
  })
})
