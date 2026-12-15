import { inject, injectable } from 'inversify'
import { MAIN_CONTENT_SCRIPT_ID } from '@/background/scripting/ScriptingManager'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { platform } from '@/common/platform/platform'
import { createRpcClient } from '@/common/rpc/client'
import type { RPCResponse } from '@/common/rpc/types'
import type { ControllerMethods } from '@/common/rpcClient/controller/types'
import type { MountMirror } from '@/content/controller/common/devMountMirror'
import { MOUNT_MIRROR_GLOBAL } from '@/content/controller/common/devMountMirror'
import { isUnreachableTabError } from '../isUnreachableTabError'
import { type AnyMethodDef, defineMethod, type DevNamespace } from '../registry'
import { resolveTabId } from '../resolveTabId'

export type { MountMirror }

export interface MountApi {
  current(tabId?: number): Promise<MountMirror | undefined>
  waitForMount(tabId?: number, timeoutMs?: number): Promise<MountMirror>
  waitForRegistration(pattern: string, timeoutMs?: number): Promise<void>
  mountCustom(episodeId: number, tabId?: number): Promise<void>
  unmount(tabId?: number): Promise<void>
}

const DEFAULT_WAIT_TIMEOUT_MS = 10_000
const POLL_INTERVAL_MS = 100

async function readMirror(tabId: number): Promise<MountMirror | undefined> {
  try {
    const results = await platform.scripting.executeScript({
      target: { tabId },
      world: 'ISOLATED',
      func: (key: string) => {
        return (globalThis as unknown as Record<string, unknown>)[key] as
          | MountMirror
          | undefined
      },
      args: [MOUNT_MIRROR_GLOBAL],
    })
    return results[0]?.result ?? undefined
  } catch (err) {
    if (isUnreachableTabError(err)) {
      return undefined
    }
    throw err
  }
}

function controllerOn(tabId: number) {
  return createRpcClient<ControllerMethods>(async (payload) => {
    return (await platform.tabs.sendMessage(
      tabId,
      payload
    )) as RPCResponse<unknown>
  })
}

// Until the controller registers its handlers, the tab either has no listener
// at all or has only listeners that leave the method unanswered.
function isControllerNotReady(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err)
  return (
    message.includes('Receiving end does not exist') ||
    message.includes('returned undefined')
  )
}

// The controller registers its RPC handlers once its UI has mounted, a moment
// after the page loads, so a call made right after a navigation waits for it.
async function waitForController(
  method: string,
  tabId?: number
): Promise<number> {
  const target = await resolveTabId(tabId)
  if (target === undefined) {
    throw new Error(`mount.${method}: no tab to mount on`)
  }
  const controller = controllerOn(target)
  const deadline = Date.now() + DEFAULT_WAIT_TIMEOUT_MS
  for (;;) {
    try {
      await controller.ping()
      return target
    } catch (err) {
      if (!isControllerNotReady(err)) {
        throw err
      }
      if (Date.now() >= deadline) {
        const reason = err instanceof Error ? err.message : String(err)
        throw new Error(
          `mount.${method}: the controller on tab ${target} did not answer: ${reason}`,
          { cause: err }
        )
      }
    }
    await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
  }
}

@injectable('Singleton')
export class MountNamespace implements DevNamespace {
  readonly name = 'mount'
  readonly description =
    'Inspect what danmaku is currently mounted on a tab (read from the controller content script)'
  readonly methods: readonly AnyMethodDef[]

  constructor(
    @inject(DanmakuService)
    private readonly danmakuService: DanmakuService
  ) {
    this.methods = [
      defineMethod({
        name: 'current',
        description:
          'Snapshot of the controller mount mirror for a tab. Returns undefined if the controller is not running on that tab. Defaults to the active tab.',
        kind: 'read',
        args: [{ name: 'tabId', type: 'number', optional: true }],
        handler: async (tabId?: number) => {
          const target = await resolveTabId(tabId)
          if (target === undefined) {
            return undefined
          }
          return readMirror(target)
        },
      }),
      defineMethod({
        name: 'waitForMount',
        description:
          'Poll mount.current() until isMounted is true or timeoutMs elapses. Rejects on timeout. Defaults to the active tab.',
        kind: 'read',
        args: [
          { name: 'tabId', type: 'number', optional: true },
          { name: 'timeoutMs', type: 'number', optional: true },
        ],
        handler: async (tabId?: number, timeoutMs?: number) => {
          const target = await resolveTabId(tabId)
          if (target === undefined) {
            throw new Error('mount.waitForMount: no tab to inspect')
          }
          const deadline = Date.now() + (timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS)
          while (Date.now() < deadline) {
            const mirror = await readMirror(target)
            if (mirror?.isMounted) {
              return mirror
            }
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
          }
          throw new Error(
            `mount.waitForMount: tab ${target} did not reach isMounted=true within ${timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS}ms`
          )
        },
      }),
      defineMethod({
        name: 'waitForRegistration',
        description:
          'Poll until the controller content script is registered for `pattern`. Lets seed helpers wait out the async propagation from storage write → MountConfigService.onChange → scripting.registerContentScripts.',
        kind: 'read',
        args: [
          { name: 'pattern', type: 'string' },
          { name: 'timeoutMs', type: 'number', optional: true },
        ],
        handler: async (pattern: string, timeoutMs?: number) => {
          const deadline = Date.now() + (timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS)
          while (Date.now() < deadline) {
            const scripts =
              await platform.scripting.getRegisteredContentScripts({
                ids: [MAIN_CONTENT_SCRIPT_ID],
              })
            if (scripts[0]?.matches?.includes(pattern)) {
              return
            }
            await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS))
          }
          throw new Error(
            `mount.waitForRegistration: pattern '${pattern}' was not registered within ${timeoutMs ?? DEFAULT_WAIT_TIMEOUT_MS}ms`
          )
        },
      }),
      defineMethod({
        name: 'mountCustom',
        description:
          'Mount a custom (local) episode on a tab through the controller, as the popup does. Defaults to the active tab.',
        kind: 'write',
        args: [
          { name: 'episodeId', type: 'number' },
          { name: 'tabId', type: 'number', optional: true },
        ],
        handler: async (episodeId: number, tabId?: number) => {
          const [episode] = await this.danmakuService.filterCustomLite({
            ids: [episodeId],
          })
          if (!episode) {
            throw new Error(`mount.mountCustom: no custom episode ${episodeId}`)
          }
          const target = await waitForController('mountCustom', tabId)
          await controllerOn(target).danmakuMount([episode])
        },
      }),
      defineMethod({
        name: 'unmount',
        description:
          'Unmount whatever danmaku the controller has mounted on a tab. Defaults to the active tab.',
        kind: 'write',
        args: [{ name: 'tabId', type: 'number', optional: true }],
        handler: async (tabId?: number) => {
          const target = await waitForController('unmount', tabId)
          await controllerOn(target).danmakuUnmount()
        },
      }),
    ]
  }
}
