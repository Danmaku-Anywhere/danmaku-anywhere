import { DevApiError, type Registry, SILENT_KEYS } from '../devApi/registry'
import type { StandaloneBus } from './bus'

interface DevApiCall {
  path: string[]
  args: unknown[]
}

const TOP_LEVEL = new Set(['describe', 'help'])

// Methods such as mount.waitForMount take their own timeout, which may well be
// longer than the bus's default for a message.
const DEV_API_TIMEOUT_MS = 10 * 60_000

export function serveDevApi(bus: StandaloneBus, registry: Registry) {
  bus.handle('devApi', async (payload) => {
    const { path, args } = payload as DevApiCall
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
    return bus.request(
      'background',
      'devApi',
      { path, args } satisfies DevApiCall,
      {
        timeoutMs: DEV_API_TIMEOUT_MS,
        raw: true,
      }
    )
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
