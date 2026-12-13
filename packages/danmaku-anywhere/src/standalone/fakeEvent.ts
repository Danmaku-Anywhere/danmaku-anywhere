type AnyListener = (...args: never[]) => unknown

export interface FakeEvent<T extends AnyListener> {
  addListener(listener: T): void
  removeListener(listener: T): void
  hasListener(listener: T): boolean
  hasListeners(): boolean
  listeners(): T[]
  dispatch(...args: Parameters<T>): Promise<void>
}

export function createFakeEvent<
  T extends AnyListener = AnyListener,
>(): FakeEvent<T> {
  const listeners = new Set<T>()
  return {
    addListener: (listener) => {
      listeners.add(listener)
    },
    removeListener: (listener) => {
      listeners.delete(listener)
    },
    hasListener: (listener) => listeners.has(listener),
    hasListeners: () => listeners.size > 0,
    listeners: () => [...listeners],
    dispatch: async (...args) => {
      await Promise.allSettled(
        [...listeners].map(async (listener) => listener(...args))
      )
    },
  }
}
