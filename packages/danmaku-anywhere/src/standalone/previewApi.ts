import type {
  CommentEntity,
  CustomEpisode,
} from '@danmaku-anywhere/danmaku-model'
import { zCombinedDanmaku } from '@danmaku-anywhere/danmaku-model'
import type { RpcClient } from '@/common/rpc/client'
import type { BackgroundMethods } from '@/common/rpcClient/background/types'
import type { ControllerMethods } from '@/common/rpcClient/controller/types'

export interface PreviewEpisodeInput {
  title: string
  comments: CommentEntity[]
}

export interface PreviewApi {
  /** Resolves once the page's controller answers, so mount can reach it. */
  ready: Promise<void>
  /**
   * Saves the comments as a local episode and returns its id. Adding the same
   * title and comments again returns the episode already saved.
   */
  addEpisode: (input: PreviewEpisodeInput) => Promise<number>
  mount: (episodeId: number) => Promise<void>
  unmount: () => Promise<void>
  /**
   * The closed shadow root that holds the danmaku nodes (`.da-danmaku`), or
   * null before the player has attached it.
   */
  playerRoot: () => ShadowRoot | null
}

type PreviewBackgroundMethods = Pick<
  BackgroundMethods,
  'episodeImport' | 'episodeFilterCustom' | 'episodeFilterCustomLite'
>

interface PreviewApiDeps {
  background: RpcClient<PreviewBackgroundMethods>
  controller: RpcClient<
    Pick<ControllerMethods, 'ping' | 'danmakuMount' | 'danmakuUnmount'>
  >
  playerRoot: () => ShadowRoot | null
  readyTimeoutMs?: number
  readyIntervalMs?: number
}

const DEFAULT_READY_TIMEOUT_MS = 30_000
const DEFAULT_READY_INTERVAL_MS = 100

function sameComments(stored: CommentEntity[], added: CommentEntity[]) {
  if (stored.length !== added.length) {
    return false
  }
  return stored.every((comment, i) => {
    return comment.p === added[i].p && comment.m === added[i].m
  })
}

// The controller registers its message handlers once its React tree mounts,
// which is some time after the page script imports it.
async function waitForController(
  controller: PreviewApiDeps['controller'],
  timeoutMs: number,
  intervalMs: number
): Promise<void> {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    try {
      const { data } = await controller.ping()
      if (data === true) {
        return
      }
    } catch {
      // Not listening yet.
    }
    if (Date.now() >= deadline) {
      throw new Error('The preview controller did not start')
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
}

export function createPreviewApi(deps: PreviewApiDeps): PreviewApi {
  const { background, controller } = deps
  const ready = waitForController(
    controller,
    deps.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS,
    deps.readyIntervalMs ?? DEFAULT_READY_INTERVAL_MS
  )
  // mount and unmount report the failure; a script that never calls them
  // should not see an unhandled rejection.
  ready.catch(() => undefined)

  async function findSaved(
    title: string,
    comments: CommentEntity[],
    alreadyImported: boolean
  ): Promise<number> {
    const { data: all } = await background.episodeFilterCustomLite({
      all: true,
    })
    const sameTitle = all
      .filter((episode) => episode.title === title)
      .toSorted((a, b) => b.id - a.id)
    if (!alreadyImported) {
      if (sameTitle.length === 0) {
        throw new Error(`Episode "${title}" was imported but not found`)
      }
      return sameTitle[0].id
    }
    // Import stores comments the way the schema normalizes them, so compare
    // against the normalized form.
    const normalized = zCombinedDanmaku.parse(comments) as CommentEntity[]
    const { data: candidates } = await background.episodeFilterCustom({
      ids: sameTitle.map((episode) => episode.id),
    })
    const match = candidates
      .toSorted((a: CustomEpisode, b: CustomEpisode) => b.id - a.id)
      .find((episode) => sameComments(episode.comments, normalized))
    if (!match) {
      throw new Error(`Episode "${title}" is already saved but not found`)
    }
    return match.id
  }

  async function addEpisode({
    title,
    comments,
  }: PreviewEpisodeInput): Promise<number> {
    const { data: result } = await background.episodeImport([
      { title, data: comments },
    ])
    const failure = result.error.find((item) => item.title === title)
    if (failure) {
      throw new Error(`Could not add "${title}": ${failure.message}`)
    }
    const alreadyImported = result.alreadyImported.some(
      (item) => item.title === title
    )
    return findSaved(title, comments, alreadyImported)
  }

  async function mount(episodeId: number): Promise<void> {
    const { data: episodes } = await background.episodeFilterCustomLite({
      id: episodeId,
    })
    const episode = episodes.find((item) => item.id === episodeId)
    if (!episode) {
      throw new Error(`No local episode with id ${episodeId}`)
    }
    await ready
    await controller.danmakuMount([episode])
  }

  async function unmount(): Promise<void> {
    await ready
    await controller.danmakuUnmount()
  }

  return { ready, addEpisode, mount, unmount, playerRoot: deps.playerRoot }
}

declare global {
  interface Window {
    danmakuAnywherePreview?: PreviewApi
  }
}
