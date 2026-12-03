import {
  type ExtStorageType,
  getStorageArea,
} from '@/common/storage/getStorageArea'
import { IncompleteStoreError } from './IncompleteStoreError'
import {
  decodeEnvelope,
  encodeEnvelope,
  isLayoutKey,
  layoutItems,
  type StoreLayout,
} from './storeLayout'
import type { Options } from './types'

type StorageChanges = Record<string, chrome.storage.StorageChange>

export interface OptionsStorageLocation extends StoreLayout {
  readonly area: ExtStorageType
}

export class OptionsStorage<T> {
  private readonly watchers = new Set<(changes: StorageChanges) => void>()

  constructor(private readonly location: OptionsStorageLocation) {}

  get key(): string {
    return this.location.key
  }

  private get splittable(): boolean {
    return (this.location.parts ?? []).length > 0
  }

  async read(): Promise<Options<T> | undefined> {
    const items = await this.readItems()
    return decodeEnvelope(this.location, items) as Options<T> | undefined
  }

  async write(envelope: Options<T>): Promise<void> {
    const area = getStorageArea(this.location.area)
    const existing = this.splittable ? await this.readItems() : {}
    await area.set(encodeEnvelope(this.location, envelope, existing))
  }

  watch(listener: (envelope: Options<T> | undefined) => void): () => void {
    const area = getStorageArea(this.location.area)
    const onChanged = (changes: StorageChanges) => {
      const touched = Object.keys(changes).some((key) => {
        return isLayoutKey(this.location, key)
      })
      if (!touched) {
        return
      }
      void this.read().then(listener, () => undefined)
    }
    area.onChanged.addListener(onChanged)
    this.watchers.add(onChanged)
    return () => {
      area.onChanged.removeListener(onChanged)
      this.watchers.delete(onChanged)
    }
  }

  // A store that can be split is read with the whole area in one call: the
  // number of chunks is only known from the store's item, and a second call
  // could see another context's write.
  private async readItems(): Promise<Record<string, unknown>> {
    const area = getStorageArea(this.location.area)
    if (!this.splittable) {
      return area.get(this.key)
    }
    return layoutItems(this.location, await area.get(null))
  }

  unwatchAll() {
    const area = getStorageArea(this.location.area)
    for (const watcher of this.watchers) {
      area.onChanged.removeListener(watcher)
    }
    this.watchers.clear()
  }
}

// A split store reads as incomplete while another device's write is still
// syncing in, so this waits for the read that adds up. The watch starts
// before the first read so a chunk landing in between is not missed.
export function readWhole<T>(
  storage: OptionsStorage<T>
): Promise<Options<T> | undefined> {
  return new Promise((resolve, reject) => {
    const stop = storage.watch((envelope) => {
      stop()
      resolve(envelope)
    })
    storage.read().then(
      (envelope) => {
        stop()
        resolve(envelope)
      },
      (error: unknown) => {
        if (!(error instanceof IncompleteStoreError)) {
          stop()
          reject(error)
        }
      }
    )
  })
}
