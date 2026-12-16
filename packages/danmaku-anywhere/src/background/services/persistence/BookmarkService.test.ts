import 'fake-indexeddb/auto'
import type {
  EpisodeMeta,
  EpisodeStub,
  SeasonInsert,
  WithSeason,
} from '@danmaku-anywhere/danmaku-model'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProviderService } from '@/background/services/providers/ProviderService'
import { DANMAKU_DB_NAME, DanmakuAnywhereDb } from '@/common/db/db'
import { makeSeasonRow } from '@/tests/factories'
import { BookmarkService } from './BookmarkService'

const stub = (indexedId: string, episodeNumber?: number): EpisodeStub => ({
  providerIds: {},
  title: `ep ${indexedId}`,
  episodeNumber,
  indexedId,
})

describe('BookmarkService.preloadNextEpisode', () => {
  let db: DanmakuAnywhereDb
  let service: BookmarkService
  let seasonId: number
  let provider: {
    getDanmaku: ReturnType<typeof vi.fn<ProviderService['getDanmaku']>>
    fetchEpisodesBySeason: ReturnType<
      typeof vi.fn<ProviderService['fetchEpisodesBySeason']>
    >
  }

  beforeEach(async () => {
    await Dexie.delete(DANMAKU_DB_NAME)
    db = new DanmakuAnywhereDb()
    await db.open()
    service = new BookmarkService(db)
    seasonId = await db.season.add(makeSeasonRow({}))
    provider = {
      getDanmaku: vi.fn<ProviderService['getDanmaku']>(),
      fetchEpisodesBySeason: vi.fn<ProviderService['fetchEpisodesBySeason']>(),
    }
  })

  afterEach(async () => {
    db.close()
    await Dexie.delete(DANMAKU_DB_NAME)
  })

  async function seedBookmark(episodes: EpisodeStub[], lastRefreshed: number) {
    await db.bookmark.add({
      seasonId,
      episodes,
      lastRefreshed,
      timeUpdated: 0,
      version: 1,
    })
  }

  function fetchReturns(...episodes: EpisodeStub[]) {
    provider.fetchEpisodesBySeason.mockResolvedValue(
      episodes as Awaited<ReturnType<ProviderService['fetchEpisodesBySeason']>>
    )
  }

  const run = (autoBookmark: boolean) =>
    service.preloadNextEpisode(
      {
        indexedId: 'a',
        episodeNumber: 1,
        seasonId,
      } as WithSeason<EpisodeMeta>,
      provider as unknown as ProviderService, // lint-specs-allow-cast: ProviderService has private fields; double only implements the 2 methods this test calls
      autoBookmark
    )

  const preloaded = (indexedId: string, episodeNumber: number) => ({
    type: 'by-stub',
    stub: stub(indexedId, episodeNumber),
    seasonId,
    options: { automatic: true },
  })

  it('does nothing when not bookmarked and autoBookmark is off', async () => {
    expect(await run(false)).toBe(false)

    expect(await service.getBySeason(seasonId)).toBeUndefined()
    expect(provider.getDanmaku).not.toHaveBeenCalled()
  })

  it('auto-bookmarks then preloads when not bookmarked and autoBookmark is on', async () => {
    fetchReturns(stub('a', 1), stub('b', 2))

    expect(await run(true)).toBe(true)

    expect((await service.getBySeason(seasonId))?.episodes).toEqual([
      stub('a', 1),
      stub('b', 2),
    ])
    expect(provider.getDanmaku).toHaveBeenCalledWith(preloaded('b', 2))
  })

  it('preloads the next stub for a bookmarked show without reporting a new bookmark', async () => {
    await seedBookmark([stub('a', 1), stub('b', 2)], Date.now())

    expect(await run(false)).toBe(false)

    expect(provider.getDanmaku).toHaveBeenCalledWith(preloaded('b', 2))
  })

  it('does not refresh or fetch when next is missing but bookmark is fresh', async () => {
    await seedBookmark([stub('a', 1)], Date.now())

    await run(false)

    expect(provider.fetchEpisodesBySeason).not.toHaveBeenCalled()
    expect(provider.getDanmaku).not.toHaveBeenCalled()
  })

  it('refreshes once and retries when next is missing and bookmark is stale', async () => {
    await seedBookmark([stub('a', 1)], 0)
    fetchReturns(stub('a', 1), stub('b', 2))

    await run(false)

    expect((await service.getBySeason(seasonId))?.episodes).toEqual([
      stub('a', 1),
      stub('b', 2),
    ])
    expect(provider.getDanmaku).toHaveBeenCalledWith(preloaded('b', 2))
  })

  it('does not fetch when next is still missing after refresh', async () => {
    await seedBookmark([stub('a', 1)], 0)
    fetchReturns(stub('a', 1))

    await run(false)

    expect(provider.fetchEpisodesBySeason).toHaveBeenCalledTimes(1)
    expect(provider.getDanmaku).not.toHaveBeenCalled()
  })
})

describe('BookmarkService.deleteByProviderConfig', () => {
  let db: DanmakuAnywhereDb
  let service: BookmarkService

  async function addBookmarkedSeason(
    overrides: Partial<SeasonInsert>
  ): Promise<number> {
    const seasonId = await db.season.add(makeSeasonRow(overrides))
    await db.bookmark.add({
      seasonId,
      episodes: [],
      lastRefreshed: 0,
      timeUpdated: 0,
      version: 1,
    })
    return seasonId
  }

  beforeEach(async () => {
    await Dexie.delete(DANMAKU_DB_NAME)
    db = new DanmakuAnywhereDb()
    await db.open()
    service = new BookmarkService(db)
  })

  afterEach(async () => {
    db.close()
    await Dexie.delete(DANMAKU_DB_NAME)
  })

  it('deletes only the bookmarks of seasons fetched by that config', async () => {
    const deleted = await addBookmarkedSeason({
      providerConfigId: 'server-a',
    })
    const sameServerOtherConfig = await addBookmarkedSeason({
      providerConfigId: 'server-a-again',
    })
    const builtin = await addBookmarkedSeason({
      providerConfigId: 'dandanplay',
    })

    await service.deleteByProviderConfig('server-a')

    expect(await db.bookmark.where({ seasonId: deleted }).first()).toBe(
      undefined
    )
    expect(
      await db.bookmark.where({ seasonId: sameServerOtherConfig }).first()
    ).toBeDefined()
    expect(await db.bookmark.where({ seasonId: builtin }).first()).toBeDefined()
    expect(await db.season.get(deleted)).toBeDefined()
  })
})
