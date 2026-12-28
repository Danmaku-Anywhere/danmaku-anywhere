import type { Episode, WithSeason } from '@danmaku-anywhere/danmaku-model'
import { Mutex } from 'async-mutex'
import { inject, injectable } from 'inversify'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { ManifestRegistry } from '@/background/services/providers/ManifestRegistry'
import { retryAfterMs } from '@/background/services/providers/retryAfterMs'
import { alarmKeys } from '@/common/alarms/constants'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { COMMENT_UPLOAD_URL } from '@/common/options/providerConfig/constant'
import { platform } from '@/common/platform/platform'
import { ExtStorageService } from '@/common/storage/ExtStorageService'
import { buildCommentUpload, isSharedSite } from './commentUpload'

const DAY_MS = 24 * 60 * 60_000
const MAX_QUEUED = 100
const MAX_AGE_MS = 7 * DAY_MS
const MIN_GAP_MS = 10_000
const FIRST_RETRY_MS = 5 * 60_000
// Chrome stops a service worker whose fetch takes over 30 seconds to answer.
const REQUEST_TIMEOUT_MS = 25_000

/**
 * Points at the stored episode rather than copying its comments. `timeUpdated`
 * tells the download that was queued from an import or a later download that
 * replaced it.
 */
interface QueuedUpload {
  episodeId: number
  timeUpdated: number
  queuedAt: number
  ddpEpisodeId?: number
}

interface ShareQueue {
  uploads: QueuedUpload[]
  waitUntil: number
  failures: number
}

const EMPTY_QUEUE: ShareQueue = { uploads: [], waitUntil: 0, failures: 0 }

function isSameUpload(a: QueuedUpload, b: QueuedUpload): boolean {
  return a.episodeId === b.episodeId && a.timeUpdated === b.timeUpdated
}

function without(queue: ShareQueue, upload: QueuedUpload): QueuedUpload[] {
  return queue.uploads.filter((queued) => !isSameUpload(queued, upload))
}

/**
 * Sends downloaded comments to our server for users who turned sharing on. The
 * queue lives in storage and an alarm drives it, one upload per alarm, so it
 * survives the service worker being stopped.
 */
@injectable('Singleton')
export class CommentShareService {
  private readonly logger: ILogger
  private readonly store = new ExtStorageService<ShareQueue>(
    'commentShareQueue',
    { storageType: 'local' }
  )
  private readonly lock = new Mutex()
  private sending: AbortController | null = null

  constructor(
    @inject(DanmakuService) private danmakuService: DanmakuService,
    @inject(ManifestRegistry) private manifestRegistry: ManifestRegistry,
    @inject(ExtensionOptionsService)
    private extensionOptions: ExtensionOptionsService,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[CommentShareService]')
  }

  setup() {
    platform.alarms.onAlarm.addListener((alarm) => {
      if (alarm.name === alarmKeys.SHARE_COMMENTS) {
        void this.sendNext()
      }
    })
    this.extensionOptions.onChange((options) => {
      if (!options.shareComments) {
        this.sending?.abort()
        void this.lock.runExclusive(() => this.empty())
      }
    })
    void this.update()
  }

  /** Queues a fresh download. Never throws, so sharing cannot fail a download. */
  async add(
    episode: WithSeason<Episode>,
    ddpEpisodeId?: number
  ): Promise<void> {
    try {
      if (!(await this.isShareable(episode))) {
        return
      }
      const upload: QueuedUpload = {
        episodeId: episode.id,
        timeUpdated: episode.timeUpdated,
        queuedAt: Date.now(),
        ddpEpisodeId,
      }
      await this.update((queue) => ({
        ...queue,
        uploads: [
          ...queue.uploads.filter((q) => q.episodeId !== upload.episodeId),
          upload,
        ].slice(-MAX_QUEUED),
      }))
    } catch (e) {
      this.logger.error('Failed to queue an upload', e)
    }
  }

  private async isShareable({ season }: WithSeason<Episode>): Promise<boolean> {
    if (!isSharedSite(season.manifestId)) {
      return false
    }
    const manifests = await this.manifestRegistry.listManifests()
    const manifest = manifests.find(({ id }) => id === season.manifestId)
    return manifest !== undefined && manifest.kind !== 'user'
  }

  /**
   * Every write goes through here: it empties the queue while sharing is off,
   * drops what is too old, and keeps the alarm in step with what is left.
   */
  private async update(
    change: (queue: ShareQueue) => ShareQueue = (queue) => queue
  ): Promise<void> {
    await this.lock.runExclusive(async () => {
      const { shareComments } = await this.extensionOptions.get()
      const stored = await this.store.read()
      const current = stored ?? EMPTY_QUEUE
      if (!shareComments) {
        await this.empty()
        return
      }
      const oldest = Date.now() - MAX_AGE_MS
      const queue = change({
        ...current,
        uploads: current.uploads.filter(({ queuedAt }) => queuedAt > oldest),
      })
      if (stored || queue.uploads.length > 0) {
        await this.store.set(queue)
      }
      await this.schedule(queue.uploads.length > 0, queue.waitUntil)
    })
  }

  // Leaves the wait in place, so turning sharing off and on again does not cut
  // short what the server asked for.
  private async empty(): Promise<void> {
    const stored = await this.store.read()
    if (stored && stored.uploads.length > 0) {
      await this.store.set({ ...stored, uploads: [] })
    }
    await this.schedule(false, 0)
  }

  private async schedule(hasUploads: boolean, waitUntil: number) {
    if (!hasUploads) {
      await platform.alarms.clear(alarmKeys.SHARE_COMMENTS)
      return
    }
    const now = Date.now()
    const earliest = Math.max(waitUntil, now)
    const latest = Math.max(waitUntil, now + MIN_GAP_MS)
    const alarm = await platform.alarms.get(alarmKeys.SHARE_COMMENTS)
    const planned = alarm?.scheduledTime ?? 0
    if (planned < earliest || planned > latest) {
      await platform.alarms.create(alarmKeys.SHARE_COMMENTS, { when: latest })
    }
  }

  private async sendNext(): Promise<void> {
    if (this.sending) {
      return
    }
    const controller = new AbortController()
    this.sending = controller
    try {
      const upload = await this.takeNext()
      if (upload) {
        await this.send(upload, controller.signal)
      }
    } catch (e) {
      this.logger.error('Failed to share comments', e)
    } finally {
      this.sending = null
    }
  }

  /**
   * Books the wait for a failed upload before it is sent, and moves it to the
   * back. If the service worker stops half way, or the request fails, the next
   * try then comes later and starts with another episode.
   */
  private async takeNext(): Promise<QueuedUpload | undefined> {
    let next: QueuedUpload | undefined
    await this.update((queue) => {
      const now = Date.now()
      const first = queue.uploads.at(0)
      if (!first || now < queue.waitUntil) {
        return queue
      }
      next = first
      const wait = Math.min(FIRST_RETRY_MS * 2 ** queue.failures, DAY_MS)
      return {
        uploads: [...without(queue, first), first],
        waitUntil: now + wait,
        failures: queue.failures + 1,
      }
    })
    return next
  }

  private async send(upload: QueuedUpload, signal: AbortSignal) {
    const body = await this.buildBody(upload)
    if (body === null) {
      await this.finish(upload)
      return
    }

    let response: Response
    try {
      response = await fetch(COMMENT_UPLOAD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'omit',
        redirect: 'manual',
        body,
        signal: AbortSignal.any([
          signal,
          AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        ]),
      })
    } catch (e) {
      this.logger.debug('Upload did not get through', e)
      return
    }

    const { status } = response
    this.logger.debug(`Upload answered ${status}`)
    if (status === 204 || status === 400 || status === 413) {
      await this.finish(upload)
      return
    }
    if (status === 429) {
      const retryAfter = response.headers.get('Retry-After') ?? undefined
      await this.pause(retryAfterMs(retryAfter, Date.now()))
      return
    }
    if (status < 500) {
      await this.pause(DAY_MS)
    }
  }

  private async buildBody(upload: QueuedUpload): Promise<string | null> {
    const [episode] = await this.danmakuService.filter({
      ids: [upload.episodeId],
    })
    if (!episode || episode.timeUpdated !== upload.timeUpdated) {
      return null
    }
    return buildCommentUpload(episode, upload.ddpEpisodeId)
  }

  private finish(upload: QueuedUpload): Promise<void> {
    return this.update((queue) => ({
      uploads: without(queue, upload),
      waitUntil: Date.now() + MIN_GAP_MS,
      failures: 0,
    }))
  }

  private pause(wait: number): Promise<void> {
    return this.update((queue) => ({
      ...queue,
      waitUntil: Date.now() + Math.max(wait, MIN_GAP_MS),
      failures: 0,
    }))
  }
}
