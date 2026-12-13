import { installChromeShim } from './installChromeShim'
import previewVideoUrl from './media/preview.webm?url'
import { BACKGROUND_READY_EVENT, workerName } from './session'

const sessionId = crypto.randomUUID()
const tabUrl = location.href
const { bus } = installChromeShim({ role: 'content', sessionId, tabUrl })

const backgroundReady = new Promise<void>((resolve) => {
  bus.on(BACKGROUND_READY_EVENT, () => resolve())
})

const worker = new Worker(new URL('./backgroundEntry.ts', import.meta.url), {
  type: 'module',
  name: workerName({ sessionId, tabUrl }),
})

async function resetPreview() {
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

await backgroundReady

const popupFrame = document.querySelector<HTMLIFrameElement>('#popup-frame')
if (popupFrame) {
  popupFrame.src = `/standalone-popup.html?session=${encodeURIComponent(sessionId)}`
}

// The extension injects the player into every frame and the controller into
// pages a mount config matches. Here both run in the preview page.
await import('@/content/player/index')
await import('@/content/controller/index')
