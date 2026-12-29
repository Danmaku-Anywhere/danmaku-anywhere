import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'

/**
 * Lets Enter and Space work the button. Pointers go through the drag gesture,
 * so their clicks do not toggle anything here.
 */
export function keyboardToggleProps(onToggle: (button: HTMLElement) => void) {
  return {
    onClick: (event: MouseEvent<HTMLElement>) => {
      if (event.detail === 0) {
        onToggle(event.currentTarget)
        return
      }
      event.currentTarget.blur()
    },
    // A button that kept focus after a mouse click would take the next Space
    // meant for the player. Blurring on pointerdown would end its :active state,
    // and the click after a drag is swallowed by the gesture.
    onPointerUpCapture: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.blur()
    },
    // Players bind these keys on the document.
    onKeyDown: (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.stopPropagation()
      }
    },
  }
}
