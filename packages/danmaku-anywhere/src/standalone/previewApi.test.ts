import 'fake-indexeddb/auto'
import type { GenericEpisodeLite } from '@danmaku-anywhere/danmaku-model'
import { Dexie } from 'dexie'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { SeasonService } from '@/background/services/persistence/SeasonService'
import { DANMAKU_DB_NAME, DanmakuAnywhereDb } from '@/common/db/db'
import { createRpcClient } from '@/common/rpc/client'
import type { RPCPayload, RPCResponse } from '@/common/rpc/types'
import type { BackgroundMethods } from '@/common/rpcClient/background/types'
import type { ControllerMethods } from '@/common/rpcClient/controller/types'
import { silentLogger } from '@/tests/silentLogger'
import { createPreviewApi } from './previewApi'

/**
 * The preview page API saves comments through the background's import RPC,
 * backed here by the real DanmakuService on an in-memory database, and mounts
 * them through the controller RPC. It returns the saved episode's id, gives the
 * same id back for a repeated add, refuses comments that cannot import, and
 * waits for the controller to answer before mounting.
 */

type Handlers = Record<string, (input: never) => Promise<unknown> | unknown>

function serve(handlers: Handlers) {
  return async (
    payload: RPCPayload<unknown>
  ): Promise<RPCResponse<unknown>> => {
    const handler = handlers[payload.method]
    if (!handler) {
      throw new Error('Receiving end does not exist')
    }
    try {
      const output = await handler(payload.input as never)
      return { state: 'success', output, context: {} }
    } catch (error) {
      return { state: 'errored', error: (error as Error).message }
    }
  }
}

function comments(count: number, label = 'c') {
  return Array.from({ length: count }, (_, i) => ({
    p: `${i},1,16777215,user${i}`,
    m: `${label} ${i}`,
  }))
}

describe('createPreviewApi', () => {
  let db: DanmakuAnywhereDb
  let service: DanmakuService
  let mounted: GenericEpisodeLite[] | null
  let controllerListening: boolean

  function createApi() {
    const background = createRpcClient<BackgroundMethods>(
      serve({
        episodeImport: (data: Parameters<DanmakuService['import']>[0]) =>
          service.import(data),
        episodeFilterCustom: (
          filter: Parameters<DanmakuService['filterCustom']>[0]
        ) => service.filterCustom(filter),
        episodeFilterCustomLite: (
          filter: Parameters<DanmakuService['filterCustomLite']>[0]
        ) => service.filterCustomLite(filter),
      })
    )
    const controller = createRpcClient<ControllerMethods>(async (payload) => {
      if (!controllerListening) {
        throw new Error('Receiving end does not exist')
      }
      return serve({
        ping: () => true,
        danmakuMount: (episodes: GenericEpisodeLite[]) => {
          mounted = episodes
        },
        danmakuUnmount: () => {
          mounted = null
        },
      })(payload)
    })
    return createPreviewApi({
      background,
      controller,
      playerRoot: () => null,
      readyTimeoutMs: 1_000,
      readyIntervalMs: 10,
    })
  }

  beforeEach(async () => {
    await Dexie.delete(DANMAKU_DB_NAME)
    db = new DanmakuAnywhereDb()
    await db.open()
    service = new DanmakuService(new SeasonService(db), db, silentLogger)
    mounted = null
    controllerListening = true
  })

  afterEach(async () => {
    db.close()
    await Dexie.delete(DANMAKU_DB_NAME)
  })

  it('saves the comments as a local episode and mounts it by id', async () => {
    const api = createApi()

    const id = await api.addEpisode({ title: 'Dense', comments: comments(300) })
    await api.mount(id)

    const [saved] = await service.filterCustom({ ids: [id] })
    expect(saved.title).toBe('Dense')
    expect(saved.comments).toHaveLength(300)
    expect(mounted).toEqual([
      expect.objectContaining({ id, title: 'Dense', commentCount: 300 }),
    ])
  })

  it('returns the saved id for a repeated add and a new one for new comments', async () => {
    const api = createApi()

    const first = await api.addEpisode({ title: 'Same', comments: comments(5) })
    const other = await api.addEpisode({
      title: 'Same',
      comments: comments(5, 'other'),
    })
    const again = await api.addEpisode({ title: 'Same', comments: comments(5) })

    expect(again).toBe(first)
    expect(other).not.toBe(first)
    expect(await db.customEpisode.count()).toBe(2)
  })

  it('refuses comments that cannot import', async () => {
    const api = createApi()

    await expect(
      api.addEpisode({ title: 'Broken', comments: [{ p: 'x', m: 'bad' }] })
    ).rejects.toThrow('Could not add "Broken"')
    expect(await db.customEpisode.count()).toBe(0)
  })

  it('waits for the controller before mounting', async () => {
    controllerListening = false
    const api = createApi()
    const id = await api.addEpisode({ title: 'Late', comments: comments(3) })

    const mounting = api.mount(id)
    setTimeout(() => {
      controllerListening = true
    }, 50)
    await mounting

    expect(mounted).toEqual([expect.objectContaining({ id })])
  })

  it('rejects an id with no local episode', async () => {
    const api = createApi()

    await expect(api.mount(999)).rejects.toThrow('No local episode with id 999')
    expect(mounted).toBeNull()
  })

  it('unmounts what is mounted', async () => {
    const api = createApi()
    const id = await api.addEpisode({ title: 'Gone', comments: comments(3) })
    await api.mount(id)

    await api.unmount()

    expect(mounted).toBeNull()
  })
})
