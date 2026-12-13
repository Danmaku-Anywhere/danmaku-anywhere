// Errors executeScript throws when the tab is gone or cannot be scripted, which
// polling callers treat as "not there yet" and keep retrying.
export function isUnreachableTabError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return (
    message.includes('No tab with id') ||
    message.includes('Cannot access') ||
    message.includes('Frame with ID') ||
    message.includes('The tab was closed')
  )
}
