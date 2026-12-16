/**
 * Whether a key press lands in a text field. It reads the first node of the
 * composed path, because the extension's own inputs live in a shadow root and
 * the event's target is retargeted to the shadow host.
 */
export function isTypingInto(event: KeyboardEvent): boolean {
  const [target] = event.composedPath()
  if (!(target instanceof HTMLElement)) {
    return false
  }
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}
