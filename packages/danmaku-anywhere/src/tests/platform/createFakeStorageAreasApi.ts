import type {
  StorageAreaApi,
  StorageAreasApi,
  StorageChanges,
  StorageKeys,
} from '@/common/platform/StorageAreasApi'
import { createFakeEvent, type FakeEvent } from '@/standalone/fakeEvent'

export interface FakeStorageArea extends StorageAreaApi {
  readonly items: Map<string, unknown>
  readonly onChanged: FakeEvent<(changes: StorageChanges) => void>
}

export interface FakeStorageAreasApi extends StorageAreasApi {
  readonly local: FakeStorageArea
  readonly sync: FakeStorageArea
  readonly session: FakeStorageArea
}

const DROPPED = Symbol('dropped')

// Chrome keeps only what survives its own serializer: plain data, with every
// other object reduced to its own enumerable properties (so Date, Map, Set and
// RegExp become {}), unstorable values dropped from objects and nulled in
// arrays, and a reference back to an enclosing object replaced by null.
function toStoredValue(value: unknown, ancestors: object[] = []): unknown {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean'
  ) {
    return value
  }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) {
      return DROPPED
    }
    return value === 0 ? 0 : value
  }
  if (typeof value !== 'object') {
    return DROPPED
  }
  if (ancestors.includes(value)) {
    return null
  }
  const inner = [...ancestors, value]
  if (Array.isArray(value)) {
    return Array.from(value, (item) => {
      const stored = toStoredValue(item, inner)
      return stored === DROPPED ? null : stored
    })
  }
  const result: Record<string, unknown> = {}
  for (const [key, item] of Object.entries(value)) {
    const stored = toStoredValue(item, inner)
    if (stored !== DROPPED) {
      result[key] = stored
    }
  }
  return result
}

function pick(items: Map<string, unknown>, keys?: StorageKeys) {
  const result: Record<string, unknown> = {}
  if (keys === null || keys === undefined) {
    for (const [key, value] of items) {
      result[key] = structuredClone(value)
    }
    return result
  }
  if (typeof keys === 'string' || Array.isArray(keys)) {
    for (const key of typeof keys === 'string' ? [keys] : keys) {
      if (items.has(key)) {
        result[key] = structuredClone(items.get(key))
      }
    }
    return result
  }
  for (const [key, fallback] of Object.entries(keys)) {
    result[key] = items.has(key) ? structuredClone(items.get(key)) : fallback
  }
  return result
}

// Values are cloned on the way in and out, and onChanged only reports keys
// whose stored value really changed, the way Chrome does.
function createFakeStorageArea(): FakeStorageArea {
  const items = new Map<string, unknown>()
  const onChanged = createFakeEvent<(changes: StorageChanges) => void>()

  function emit(changes: StorageChanges) {
    if (Object.keys(changes).length > 0) {
      void onChanged.dispatch(changes)
    }
  }

  function removeKeys(keys: string[]) {
    const changes: StorageChanges = {}
    for (const key of keys) {
      if (items.has(key)) {
        changes[key] = { oldValue: items.get(key) }
        items.delete(key)
      }
    }
    emit(changes)
  }

  return {
    items,
    onChanged,
    get: async (keys) => pick(items, keys),
    set: async (values) => {
      const changes: StorageChanges = {}
      for (const [key, value] of Object.entries(values)) {
        const oldValue = items.get(key)
        const newValue = toStoredValue(value)
        if (newValue === DROPPED) {
          continue
        }
        if (JSON.stringify(oldValue) === JSON.stringify(newValue)) {
          continue
        }
        items.set(key, newValue)
        changes[key] = { oldValue, newValue }
      }
      emit(changes)
    },
    remove: async (keys) => {
      removeKeys(typeof keys === 'string' ? [keys] : keys)
    },
    clear: async () => {
      removeKeys([...items.keys()])
    },
  }
}

export function createFakeStorageAreasApi(): FakeStorageAreasApi {
  return {
    local: createFakeStorageArea(),
    sync: createFakeStorageArea(),
    session: createFakeStorageArea(),
  }
}
