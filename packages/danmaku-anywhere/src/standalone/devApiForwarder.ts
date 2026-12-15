import { DevApiError, type Registry, SILENT_KEYS } from '../devApi/registry'
import type { StandaloneBus } from './bus'

interface DevApiCall {
  path: string[]
  args: unknown[]
  // The bus carries JSON, which turns an undefined argument into null. Methods
  // take undefined to mean "use the default", such as the active tab, so the
  // positions are sent alongside and restored.
  undefinedAt: number[]
}

const TOP_LEVEL = new Set(['describe', 'help'])

export function serveDevApi(bus: StandaloneBus, registry: Registry) {
  bus.handle('devApi', async (payload) => {
    const { path, args, undefinedAt } = payload as DevApiCall
    for (const i of undefinedAt) {
      args[i] = undefined
    }
    if (path.length === 1 && TOP_LEVEL.has(path[0])) {
      return registry.describe()
    }
    if (path.length !== 2) {
      throw new DevApiError(`Unknown dev API path: ${path.join('.')}`)
    }
    return registry.dispatch(path[0], path[1], args)
  })
}

// The registry lives in the background worker, out of reach of scripts on the
// preview page. This gives the page the same __da shape, with every call
// carried to the worker over the bus.
export function createDevApiForwarder(bus: StandaloneBus): unknown {
  const call = (path: string[], args: unknown[]) => {
    const undefinedAt = args.flatMap((arg, i) => (arg === undefined ? [i] : []))
    return bus.request('background', 'devApi', {
      path,
      args,
      undefinedAt,
    } satisfies DevApiCall)
  }

  return new Proxy(Object.create(null), {
    get(_target, key: string | symbol) {
      if (SILENT_KEYS.has(key) || typeof key !== 'string') {
        return undefined
      }
      if (TOP_LEVEL.has(key)) {
        return () => call([key], [])
      }
      return new Proxy(Object.create(null), {
        get(_inner, method: string | symbol) {
          if (SILENT_KEYS.has(method) || typeof method !== 'string') {
            return undefined
          }
          return (...args: unknown[]) => call([key, method], args)
        },
      })
    },
  })
}
