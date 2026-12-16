import 'fake-indexeddb/auto'
import { identityKey, toIdentity } from '@danmaku-anywhere/media-title'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DANMAKU_DB_NAME, DanmakuAnywhereDb } from '@/common/db/db'
import type { MappingCommit } from '@/common/titleMapping/commit'
import { silentLogger } from '@/tests/silentLogger'
import { TitleMappingService } from './TitleMappingService'

/**
 * A matched link is written as a compare-and-set against the version the
 * match read: a link saved by hand is never overwritten, a row that changed
 * since the read is left alone, and the sighting is recorded either way
 * without moving the version.
 */

let db: DanmakuAnywhereDb
let service: TitleMappingService

beforeEach(async () => {
  await Dexie.delete(DANMAKU_DB_NAME)
  db = new DanmakuAnywhereDb()
  await db.open()
  service = new TitleMappingService(db, silentLogger)
})

afterEach(async () => {
  db.close()
  await Dexie.delete(DANMAKU_DB_NAME)
})

const identity = toIdentity({ title: 'Show', season: { kind: 'number', n: 2 } })
const id = identityKey(identity)

function commit(overrides: Partial<MappingCommit> = {}): MappingCommit {
  return {
    identity,
    displayTitle: 'Show',
    link: { providerConfigId: 'p1', seasonId: 7, via: 'auto-search' },
    expectedVersion: null,
    sighting: {
      host: 'a.example',
      raw: { title: 'Show', season: 'S2' },
      parsedBy: 'rules',
      parserVersion: 1,
    },
    ...overrides,
  }
}

describe('TitleMappingService.commit', () => {
  it('creates the row when the match read none', async () => {
    const result = await service.commit(commit(), 1000)

    const saved = await service.get(id)
    expect(result).toEqual({ status: 'committed' })
    expect(saved?.origin).toBe('auto')
    expect(saved?.getSeasonId('p1')).toBe(7)
    expect(saved?.sightings).toHaveLength(1)
  })

  it('leaves a row that changed since the match read it', async () => {
    await service.commit(commit(), 1000)
    const version = (await service.get(id))?.updatedAt ?? null
    await service.commit(
      commit({
        link: { providerConfigId: 'p1', seasonId: 8, via: 'picked' },
        expectedVersion: version,
      }),
      2000
    )

    const result = await service.commit(
      commit({ expectedVersion: version }),
      3000
    )

    expect(result).toEqual({ status: 'kept', reason: 'stale' })
    expect((await service.get(id))?.getSeasonId('p1')).toBe(8)
  })

  it('never overwrites a link saved by hand', async () => {
    await service.saveManual(
      {
        identity,
        displayTitle: 'Show',
        providerConfigId: 'p1',
        seasonId: 3,
      },
      1000
    )
    const version = (await service.get(id))?.updatedAt ?? null

    const result = await service.commit(
      commit({ expectedVersion: version }),
      2000
    )

    const saved = await service.get(id)
    expect(result).toEqual({ status: 'kept', reason: 'manual' })
    expect(saved?.getSeasonId('p1')).toBe(3)
    expect(saved?.sightings).toHaveLength(1)
  })

  it('adds a link for a provider the user did not set by hand', async () => {
    await service.commit(commit(), 1000)
    await service.setLocal(id, '/shows/show', 2000)
    await service.setProvider(id, 'p1', null, 3000)
    const version = (await service.get(id))?.updatedAt ?? null

    const result = await service.commit(
      commit({
        link: { providerConfigId: 'p1', seasonId: 9, via: 'picked' },
        expectedVersion: version,
      }),
      4000
    )

    const saved = await service.get(id)
    expect(result).toEqual({ status: 'committed' })
    expect(saved?.getSeasonId('p1')).toBe(9)
    expect(saved?.local).toBe('/shows/show')
  })

  it('records a sighting without moving the version', async () => {
    await service.commit(commit(), 1000)
    const before = await service.get(id)

    const result = await service.commit(
      commit({
        link: undefined,
        sighting: { ...commit().sighting, host: 'b.example' },
      }),
      2000
    )

    const after = await service.get(id)
    expect(result).toEqual({ status: 'sightingRecorded' })
    expect(after?.updatedAt).toBe(before?.updatedAt)
    expect(after?.sightings.map((s) => s.host)).toEqual([
      'a.example',
      'b.example',
    ])
  })

  it('writes nothing for a page with no saved mapping and no link', async () => {
    const result = await service.commit(commit({ link: undefined }), 1000)

    expect(result).toEqual({ status: 'unchanged' })
    expect(await db.titleMapping.count()).toBe(0)
  })
})

describe('TitleMappingService years', () => {
  it('leaves a row for another year alone, sighting included', async () => {
    await service.commit(commit({ year: 2015 }), 1000)
    const before = await service.get(id)

    const result = await service.commit(
      commit({
        year: 2020,
        link: undefined,
        sighting: { ...commit().sighting, host: 'b.example' },
      }),
      2000
    )

    expect(result).toEqual({ status: 'unchanged' })
    expect((await service.get(id))?.toRow()).toEqual(before?.toRow())
  })

  it('replaces an automatic row for another year with a picked season', async () => {
    await service.commit(commit({ year: 2015 }), 1000)
    const version = (await service.get(id))?.updatedAt ?? null

    const result = await service.commit(
      commit({
        year: 2020,
        link: { providerConfigId: 'p1', seasonId: 9, via: 'picked' },
        expectedVersion: version,
      }),
      1000
    )

    const saved = await service.get(id)
    expect(result).toEqual({ status: 'committed' })
    expect(saved?.year).toBe(2020)
    expect(saved?.getSeasonId('p1')).toBe(9)
    expect(saved?.updatedAt).toBeGreaterThan(version ?? 0)
  })

  it('keeps a row saved by hand for another year when a season is picked', async () => {
    await service.saveManual(
      {
        identity,
        displayTitle: 'Show',
        year: 2015,
        providerConfigId: 'p1',
        seasonId: 3,
      },
      1000
    )
    const version = (await service.get(id))?.updatedAt ?? null

    const result = await service.commit(
      commit({
        year: 2020,
        link: { providerConfigId: 'p1', seasonId: 9, via: 'picked' },
        expectedVersion: version,
      }),
      2000
    )

    expect(result).toEqual({ status: 'unchanged' })
    expect((await service.get(id))?.year).toBe(2015)
  })

  it('replaces a row for another year when a season is saved by hand', async () => {
    await service.commit(commit({ year: 2015 }), 1000)

    await service.saveManual(
      {
        identity,
        displayTitle: 'Show',
        year: 2020,
        providerConfigId: 'p1',
        seasonId: 9,
      },
      2000
    )

    const saved = await service.get(id)
    expect(saved?.year).toBe(2020)
    expect(saved?.origin).toBe('manual')
    expect(saved?.seasonIds).toEqual([9])
  })
})

describe('TitleMappingService manual edits', () => {
  it('marks a row manual once its provider is set by hand', async () => {
    await service.commit(commit(), 1000)

    await service.setProvider(id, 'p2', 11, 2000)

    const saved = await service.get(id)
    expect(saved?.origin).toBe('manual')
    expect(saved?.seasonIds.toSorted((a, b) => a - b)).toEqual([7, 11])
  })
})
