import type { StorageAreaApi } from '@/common/platform/StorageAreasApi'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import type { ChipPosition } from '@/content/player/densityPlot/chipPosition'

interface OffsetChipState {
  hintSeen?: boolean
  positions?: Record<string, ChipPosition>
}

/**
 * Where the offset chip sits on each site, and whether the drag hint has
 * been shown. Read lazily: the player script runs in every frame, so this
 * stays out of its start-up reads.
 */
export class OffsetChipStore {
  private readonly storage: ExtStorageService<OffsetChipState>
  private state: Promise<OffsetChipState> | null = null

  constructor(
    private readonly site: string,
    storage: StorageAreaApi
  ) {
    this.storage = new ExtStorageService<OffsetChipState>('offsetChip', storage)
  }

  /** Where the chip was last dropped on this site, if it ever was. */
  async position(): Promise<ChipPosition | null> {
    const state = await this.load()
    return state.positions?.[this.site] ?? null
  }

  async savePosition(position: ChipPosition) {
    const state = await this.load()
    state.positions = { ...state.positions, [this.site]: position }
    await this.storage.set(state)
  }

  async clearPosition() {
    const state = await this.load()
    const positions = { ...state.positions }
    delete positions[this.site]
    state.positions = positions
    await this.storage.set(state)
  }

  async hintSeen(): Promise<boolean> {
    return (await this.load()).hintSeen ?? false
  }

  async markHintSeen() {
    const state = await this.load()
    state.hintSeen = true
    await this.storage.set(state)
  }

  private load(): Promise<OffsetChipState> {
    this.state ??= this.storage.read().then((value) => ({ ...value }))
    return this.state
  }
}
