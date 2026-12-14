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
      // Plain assignment would treat an own "__proto__" key as the prototype.
      Object.defineProperty(result, key, {
        value: stored,
        enumerable: true,
        writable: true,
        configurable: true,
      })
    }
  }
  return result
}

function fromArgument(value: unknown): unknown {
  const stored = toStoredValue(value)
  return stored === DROPPED ? undefined : stored
}

// chrome.storage.sync limits, which Chrome measures as the key's length plus
// the JSON of its value.
const SYNC_QUOTA = {
  QUOTA_BYTES: 102_400,
  QUOTA_BYTES_PER_ITEM: 8_192,
  MAX_ITEMS: 512,
}

function itemBytes(key: string, value: unknown) {
  return key.length + JSON.stringify(value).length
}

function checkSyncQuota(next: Map<string, unknown>) {
  let total = 0
  for (const [key, value] of next) {
    const bytes = itemBytes(key, value)
    if (bytes > SYNC_QUOTA.QUOTA_BYTES_PER_ITEM) {
      throw new Error('QUOTA_BYTES_PER_ITEM quota exceeded')
    }
    total += bytes
  }
  if (total > SYNC_QUOTA.QUOTA_BYTES) {
    throw new Error('QUOTA_BYTES quota exceeded')
  }
  if (next.size > SYNC_QUOTA.MAX_ITEMS) {
    throw new Error('MAX_ITEMS quota exceeded')
  }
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
    result[key] = items.has(key)
      ? structuredClone(items.get(key))
      : fromArgument(fallback)
  }
  return result
}

// Values are cloned on the way in and out, and onChanged only reports keys
// whose stored value really changed, the way Chrome does.
function createFakeStorageArea(quota?: typeof SYNC_QUOTA): FakeStorageArea {
  const items = new Map<string, unknown>()
  const onChanged = createFakeEvent<(changes: StorageChanges) => void>()

  // Each listener gets its own copy, so one cannot change what is stored or
  // what the next listener sees.
  function emit(changes: StorageChanges) {
    if (Object.keys(changes).length > 0) {
      for (const listener of onChanged.listeners()) {
        try {
          listener(structuredClone(changes))
        } catch (error) {
          // Chrome reports a listener's error without failing the write.
          queueMicrotask(() => {
            throw error
          })
        }
      }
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
      const next = new Map(items)
      for (const [key, value] of Object.entries(values)) {
        const oldValue = items.get(key)
        const newValue = toStoredValue(value)
        if (newValue === DROPPED) {
          continue
        }
        next.set(key, newValue)
        if (JSON.stringify(oldValue) !== JSON.stringify(newValue)) {
          changes[key] = { oldValue, newValue }
        }
      }
      if (quota) {
        checkSyncQuota(next)
      }
      for (const key of Object.keys(changes)) {
        items.set(key, next.get(key))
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
    sync: createFakeStorageArea(SYNC_QUOTA),
    session: createFakeStorageArea(),
  }
}
