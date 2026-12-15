import { installStandalonePlatform } from './installStandalonePlatform'
import { findPreviewVideo, PREVIEW_VIDEOS } from './previewVideos'
import {
  BACKGROUND_FAILED_EVENT,
  BACKGROUND_READY_EVENT,
  workerName,
} from './session'

const STARTUP_TIMEOUT_MS = 30_000

const sessionId = crypto.randomUUID()
const tabUrl = location.href
const { bus } = installStandalonePlatform({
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
const videoPicker = document.querySelector<HTMLSelectElement>('#preview-video')

function showVideo(id: string | null) {
  const choice = findPreviewVideo(id)
  if (videoPicker) {
    videoPicker.value = choice.id
  }
  if (!video) {
    return
  }
  const time = video.currentTime
  const wasPlaying = !video.paused
  video.addEventListener(
    'loadedmetadata',
    () => {
      video.currentTime = time
      if (wasPlaying) {
        void video.play()
      }
    },
    { once: true }
  )
  video.src = choice.url
}

if (videoPicker) {
  videoPicker.replaceChildren(
    ...PREVIEW_VIDEOS.map(({ id, label }) => new Option(label, id))
  )
  videoPicker.addEventListener('change', () => {
    const url = new URL(location.href)
    url.searchParams.set('video', videoPicker.value)
    history.replaceState(null, '', url)
    showVideo(videoPicker.value)
  })
}
showVideo(new URLSearchParams(location.search).get('video'))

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

// The extension injects the player into every frame and the controller into
// pages a mount config matches. Here both run in the preview page.
await import('@/content/player/index')
await import('@/content/controller/index')
