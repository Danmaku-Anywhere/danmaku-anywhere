export interface ContextMenuControl {
  isOpen: () => boolean
  open: () => void
  close: () => void
}

/**
 * Opens our menu on a right-click. A right-click while it is already open
 * closes it and leaves the event alone, so the browser's own menu shows.
 */
export function routeContextMenu(
  event: Pick<MouseEvent, 'preventDefault'>,
  menu: ContextMenuControl
) {
  if (menu.isOpen()) {
    menu.close()
    return
  }
  event.preventDefault()
  menu.open()
}
