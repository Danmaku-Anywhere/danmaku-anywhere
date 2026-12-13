/**
 * Calls `onOutside` for each event of `types` that lands outside the
 * elements `isInside` accepts, and returns a function that stops watching.
 *
 * The player UI lives in a shadow root that is closed outside e2e builds. A
 * window listener sees only the shadow host in `composedPath()` for an event
 * inside a closed root, so presses on the page are judged at the window and
 * presses inside the player are judged at the root, where the path is whole.
 */
export function watchOutsidePress(
  node: Node,
  types: ('pointerdown' | 'contextmenu')[],
  isInside: (event: MouseEvent) => boolean,
  onOutside: () => void
): () => void {
  const root = node.getRootNode()
  const host = root instanceof ShadowRoot ? root.host : null

  const judge = (event: Event) => {
    if (event instanceof MouseEvent && !isInside(event)) {
      onOutside()
    }
  }
  const atWindow = (event: Event) => {
    if (host && event.composedPath().includes(host)) {
      return
    }
    judge(event)
  }

  for (const type of types) {
    window.addEventListener(type, atWindow, true)
    if (host) {
      root.addEventListener(type, judge, true)
    }
  }
  return () => {
    for (const type of types) {
      window.removeEventListener(type, atWindow, true)
      if (host) {
        root.removeEventListener(type, judge, true)
      }
    }
  }
}
