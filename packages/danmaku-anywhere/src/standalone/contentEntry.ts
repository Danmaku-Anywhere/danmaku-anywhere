import { mountMockSite, NAVIGATE_EVENT } from '@danmaku-anywhere/mock-site'
import { createDevApiForwarder } from './devApiForwarder'
import { installStandalonePlatform } from './installStandalonePlatform'
import {
  BACKGROUND_FAILED_EVENT,
  BACKGROUND_READY_EVENT,
  workerName,
} from './session'

const STARTUP_TIMEOUT_MS = 30_000

const siteRoot = document.querySelector<HTMLElement>('#mock-site')
if (!siteRoot) {
  throw new Error('The preview page needs a #mock-site element')
}
mountMockSite(siteRoot)

const sessionId = crypto.randomUUID()
const tabUrl = location.href
const { bus, setTabUrl } = installStandalonePlatform({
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

const popupButton = document.querySelector<HTMLButtonElement>(
  '[data-preview-action="popup"]'
)
let popup: HTMLElement | null = null

function closePopup() {
  popup?.remove()
  popup = null
  popupButton?.setAttribute('aria-expanded', 'false')
}

function openPopup() {
  const frame = document.createElement('iframe')
  frame.title = 'Danmaku Anywhere popup'
  frame.src = `/standalone-popup.html?session=${encodeURIComponent(sessionId)}`
  popup = document.createElement('div')
  popup.className = 'preview-popup'
  // Danmaku render in the top layer, so the popup must be a popover opened
  // after them to sit above.
  popup.popover = 'manual'
  frame.addEventListener('load', () => {
    frame.contentWindow?.addEventListener('keydown', closeOnEscape)
  })
  popup.append(frame)
  document.body.append(popup)
  popup.showPopover()
  popupButton?.setAttribute('aria-expanded', 'true')
}

function closeOnEscape(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    closePopup()
  }
}

popupButton?.addEventListener('click', () => {
  if (popup) {
    closePopup()
  } else {
    openPopup()
  }
})
document.addEventListener('pointerdown', (event) => {
  const target = event.target as Node
  if (popup && !popup.contains(target) && !popupButton?.contains(target)) {
    closePopup()
  }
})
document.addEventListener('keydown', closeOnEscape)

async function resetPreview() {
  // The popup saves its route when it unloads, so it has to be gone before
  // storage is cleared or it writes the old state back.
  closePopup()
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

const browserActions: Record<string, () => void> = {
  back: () => history.back(),
  forward: () => history.forward(),
  reload: () => location.reload(),
}
for (const [action, run] of Object.entries(browserActions)) {
  document
    .querySelector<HTMLButtonElement>(`[data-preview-action="${action}"]`)
    ?.addEventListener('click', run)
}

const address = document.querySelector<HTMLElement>('#preview-address')

function followNavigation() {
  if (address) {
    const host = document.createElement('strong')
    host.textContent = location.host
    address.replaceChildren(host, location.pathname + location.search)
  }
  setTabUrl(location.href)
}

followNavigation()
window.addEventListener(NAVIGATE_EVENT, followNavigation)
window.addEventListener('popstate', followNavigation)

try {
  await backgroundReady
  // A navigation before the worker was listening never reached it.
  setTabUrl(location.href)
} catch (error) {
  const status = document.querySelector<HTMLElement>('#preview-status')
  if (status) {
    status.hidden = false
    const reason = error instanceof Error ? error.message : String(error)
    status.textContent = `The preview failed to start: ${reason}. Try Reset preview.`
  }
  throw error
}

// The extension injects the player into every frame and the controller into
// pages a mount config matches. Here both run in the preview page.
await import('@/content/player/index')
await import('@/content/controller/index')

// Enabled only now, so the extension's top-layer roots are already shown and
// a popup opened later sits above them.
if (popupButton) {
  popupButton.disabled = false
}

globalThis.__da = createDevApiForwarder(bus) as typeof globalThis.__da
