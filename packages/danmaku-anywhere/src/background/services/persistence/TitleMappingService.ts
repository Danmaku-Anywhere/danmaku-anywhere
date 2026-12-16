import { identityKey } from '@danmaku-anywhere/media-title'
import { inject, injectable } from 'inversify'
import { DanmakuAnywhereDb } from '@/common/db/db'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type {
  CommitResult,
  ManualLink,
  MappingCommit,
} from '@/common/titleMapping/commit'
import {
  TitleMapping,
  type TitleMappingRow,
  withSighting,
} from '@/common/titleMapping/TitleMapping'
import { invariant, isServiceWorker } from '@/common/utils/utils'

function yearsDiffer(a: number | undefined, b: number | undefined) {
  return a !== undefined && b !== undefined && a !== b
}

// A season the user picked on a page for another year of the title takes
// over an automatic row, as long as the row is still the one the match read.
function pickReplaces(row: TitleMappingRow, commit: MappingCommit) {
  return (
    commit.link !== undefined &&
    commit.link.via === 'picked' &&
    row.origin === 'auto' &&
    row.updatedAt === commit.expectedVersion
  )
}

@injectable('Singleton')
export class TitleMappingService {
  private logger: ILogger

  constructor(
    @inject(DanmakuAnywhereDb) private db: DanmakuAnywhereDb,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    invariant(
      isServiceWorker(),
      'TitleMappingService is only available in service worker'
    )
    this.logger = logger.sub('[TitleMappingService]')
  }

  /**
   * Writes what a match found, as one compare-and-set: the link is written
   * only when the row is still the version the match read and the user did
   * not set that provider's link by hand. The sighting is recorded either way.
   */
  async commit(commit: MappingCommit, now = Date.now()): Promise<CommitResult> {
    const id = identityKey(commit.identity)
    return this.db.transaction('rw', this.db.titleMapping, async () => {
      const row = await this.db.titleMapping.get(id)
      let replaced: TitleMappingRow | undefined
      if (row && yearsDiffer(row.year, commit.year)) {
        if (!pickReplaces(row, commit)) {
          return { status: 'unchanged' }
        }
        replaced = row
      }
      let mapping = row && !replaced ? TitleMapping.fromRow(row) : undefined
      let result: CommitResult = { status: 'unchanged' }

      if (commit.link) {
        const { providerConfigId, seasonId, via } = commit.link
        const version = mapping ? mapping.updatedAt : null
        const expected = replaced ? null : commit.expectedVersion
        if (mapping?.isLinkedByHand(providerConfigId)) {
          result = { status: 'kept', reason: 'manual' }
        } else if (version !== expected) {
          result = { status: 'kept', reason: 'stale' }
        } else {
          mapping = (
            mapping ??
            TitleMapping.create({
              identity: commit.identity,
              displayTitle: commit.displayTitle,
              year: commit.year,
              origin: 'auto',
              now: replaced ? Math.max(now, replaced.updatedAt + 1) : now,
            })
          ).withLink(providerConfigId, seasonId, via, now)
          result = { status: 'committed' }
        }
      }

      if (!mapping) {
        return result
      }
      const sightings = withSighting(mapping.sightings, commit.sighting, now)
      if (sightings) {
        mapping = mapping.withSightings(sightings)
        if (result.status === 'unchanged') {
          result = { status: 'sightingRecorded' }
        }
      }
      if (result.status === 'committed' || sightings) {
        await this.db.titleMapping.put(mapping.toRow())
      }
      this.logger.debug('Committed title mapping', result.status)
      return result
    })
  }

  async saveManual(link: ManualLink, now = Date.now()) {
    const id = identityKey(link.identity)
    await this.db.transaction('rw', this.db.titleMapping, async () => {
      const row = await this.db.titleMapping.get(id)
      // A row for another year of the title is replaced: the user picked a
      // season for the page in front of them.
      const mapping =
        row && !yearsDiffer(row.year, link.year)
          ? TitleMapping.fromRow(row)
          : TitleMapping.create({
              identity: link.identity,
              displayTitle: link.displayTitle,
              year: link.year,
              origin: 'manual',
              now: row ? Math.max(now, row.updatedAt + 1) : now,
            })
      const linked = mapping.withLink(
        link.providerConfigId,
        link.seasonId,
        'manual',
        now
      )
      await this.db.titleMapping.put({ ...linked.toRow(), origin: 'manual' })
    })
  }

  async setProvider(
    id: string,
    providerConfigId: string,
    seasonId: number | null,
    now = Date.now()
  ) {
    await this.updateByHand(id, (mapping) => {
      if (seasonId === null) {
        return mapping.withoutProvider(providerConfigId, now)
      }
      return mapping.withLink(providerConfigId, seasonId, 'manual', now)
    })
  }

  async setLocal(id: string, folderPath: string | null, now = Date.now()) {
    await this.updateByHand(id, (mapping) =>
      mapping.withLocal(folderPath ?? undefined, now)
    )
  }

  private async updateByHand(
    id: string,
    change: (m: TitleMapping) => TitleMapping
  ) {
    await this.db.transaction('rw', this.db.titleMapping, async () => {
      const row = await this.db.titleMapping.get(id)
      if (!row) {
        return
      }
      const changed = change(TitleMapping.fromRow(row))
      await this.db.titleMapping.put({ ...changed.toRow(), origin: 'manual' })
    })
  }

  async remove(id: string) {
    await this.db.titleMapping.delete(id)
  }

  async removeMany(ids: string[]) {
    await this.db.titleMapping.bulkDelete(ids)
  }

  async get(id: string): Promise<TitleMapping | undefined> {
    const row = await this.db.titleMapping.get(id)
    return row ? TitleMapping.fromRow(row) : undefined
  }

  async getAll() {
    return TitleMapping.reviveAll(await this.db.titleMapping.toArray())
  }
}
