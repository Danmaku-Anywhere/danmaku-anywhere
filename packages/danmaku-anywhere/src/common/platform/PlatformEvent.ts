export interface PlatformEvent<T extends (...args: never[]) => unknown> {
  addListener(listener: T): void
  removeListener(listener: T): void
  hasListener(listener: T): boolean
}
