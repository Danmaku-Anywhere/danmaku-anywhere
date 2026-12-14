import { createRpcClient, type RpcMessageSender } from '@/common/rpc/client'
import { chromeRpcClient } from '@/common/rpcClient/background/client'
import type { ControllerMethods } from '@/common/rpcClient/controller/types'
import { PLAYER_ROOT_ID } from '@/content/player/constants/rootId'
import { captureShadowRoot } from './captureShadowRoot'
import { installStandalonePlatform } from './installStandalonePlatform'
import previewVideoUrl from './media/preview.webm?url'
import { createPreviewApi } from './previewApi'
import {
  BACKGROUND_FAILED_EVENT,
  BACKGROUND_READY_EVENT,
  workerName,
} from './session'

const STARTUP_TIMEOUT_MS = 30_000

const sessionId = crypto.randomUUID()
const tabUrl = location.href
const { bus, sendToPage } = installStandalonePlatform({
  role: 'content',
  sessionId,
  tabUrl,
})

const worker = new Worker(new URL('./backgroundEntry.ts', import.meta.url), {
  type: 'module',
  name: workerName({ sessionId, tabUrl }),
})

const backgroundReady = new Promise<void>((resolve, reject) => {
  bus.on(BACKGROUND_READY_EVENT, () => resolve())
  bus.on(BACKGROUND_FAILED_EVENT, (message) =>
    reject(new Error(String(message)))
  )
  worker.addEventListener('error', (event) => {
    reject(new Error(event.message || 'The background worker failed to load'))
  })
  setTimeout(() => {
    reject(new Error('The background did not start within 30 seconds'))
  }, STARTUP_TIMEOUT_MS)
})

const popupFrame = document.querySelector<HTMLIFrameElement>('#popup-frame')

async function resetPreview() {
  // The popup saves its route when it unloads, so it has to be gone before
  // storage is cleared or it writes the old state back.
  popupFrame?.remove()
  worker.terminate()
  localStorage.clear()
  sessionStorage.clear()
  const databases = await indexedDB.databases()
  await Promise.all(
    databases.map(
      ({ name }) =>
        new Promise<void>((resolve) => {
          if (!name) {
            resolve()
            return
          }
          const request = indexedDB.deleteDatabase(name)
          request.onsuccess = () => resolve()
          request.onerror = () => resolve()
          request.onblocked = () => resolve()
        })
    )
  )
  location.reload()
}

document
  .querySelector<HTMLButtonElement>('[data-preview-action="reset"]')
  ?.addEventListener('click', () => void resetPreview())

const video = document.querySelector<HTMLVideoElement>('video')
if (video) {
  video.src = previewVideoUrl
}

try {
  await backgroundReady
} catch (error) {
  const status = document.querySelector<HTMLElement>('#preview-status')
  if (status) {
    status.hidden = false
    const reason = error instanceof Error ? error.message : String(error)
    status.textContent = `The preview failed to start: ${reason}. Try Reset preview.`
  }
  throw error
}

if (popupFrame) {
  popupFrame.src = `/standalone-popup.html?session=${encodeURIComponent(sessionId)}`
}

const playerRoot = captureShadowRoot(PLAYER_ROOT_ID)

// The extension injects the player into every frame and the controller into
// pages a mount config matches. Here both run in the preview page.
await import('@/content/player/index')
await import('@/content/controller/index')

window.danmakuAnywherePreview = createPreviewApi({
  background: chromeRpcClient,
  controller: createRpcClient<ControllerMethods>(
    sendToPage as RpcMessageSender
  ),
  playerRoot,
})
