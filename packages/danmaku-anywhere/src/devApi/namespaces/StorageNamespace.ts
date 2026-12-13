import { inject, injectable } from 'inversify'
import {
  type StorageAreaApi,
  type StorageAreasApi,
  StorageAreasApiSymbol,
} from '@/common/platform/StorageAreasApi'
import {
  type AnyMethodDef,
  defineMethod,
  DevApiError,
  type DevNamespace,
} from '../registry'

export type StorageArea = 'sync' | 'local' | 'session'

const ALLOWED_AREAS: StorageArea[] = ['sync', 'local', 'session']

function getArea(storage: StorageAreasApi, area: StorageArea): StorageAreaApi {
  if (!ALLOWED_AREAS.includes(area)) {
    throw new DevApiError(`Unknown storage area: ${area}`)
  }
  const handle = storage[area]
  if (!handle) {
    throw new DevApiError(
      `chrome.storage.${area} is unavailable in this browser/runtime`
    )
  }
  return handle
}

export interface StorageApi {
  get(area: StorageArea, key: string): Promise<unknown>
  snapshot(area: StorageArea): Promise<Record<string, unknown>>
  setRaw(area: StorageArea, key: string, value: unknown): Promise<void>
  clear(): Promise<void>
}

@injectable('Singleton')
export class StorageNamespace implements DevNamespace {
  readonly name = 'storage'
  readonly description = 'Raw chrome.storage access (escape hatch for tests)'
  readonly methods: readonly AnyMethodDef[]

  constructor(
    @inject(StorageAreasApiSymbol) private readonly storage: StorageAreasApi
  ) {
    this.methods = [
      defineMethod({
        name: 'get',
        description: 'Get a value from a storage area',
        kind: 'read',
        args: [
          { name: 'area', type: "'sync'|'local'|'session'" },
          { name: 'key', type: 'string' },
        ],
        handler: async (area: StorageArea, key: string) => {
          const data = await getArea(this.storage, area).get(key)
          return data[key] ?? null
        },
      }),
      defineMethod({
        name: 'snapshot',
        description: 'Snapshot the full contents of a storage area',
        kind: 'read',
        args: [{ name: 'area', type: "'sync'|'local'|'session'" }],
        handler: (area: StorageArea) => getArea(this.storage, area).get(null),
      }),
      defineMethod({
        name: 'setRaw',
        description:
          'Write a raw value to a storage area, bypassing the typed services',
        kind: 'write',
        args: [
          { name: 'area', type: "'sync'|'local'|'session'" },
          { name: 'key', type: 'string' },
          { name: 'value', type: 'JSON-clonable' },
        ],
        handler: (area: StorageArea, key: string, value: unknown) =>
          getArea(this.storage, area).set({ [key]: value }),
      }),
      defineMethod({
        name: 'clear',
        description: 'Clear all storage areas',
        kind: 'write',
        handler: async () => {
          await Promise.all(ALLOWED_AREAS.map((a) => this.storage[a]?.clear()))
        },
      }),
    ]
  }
}
