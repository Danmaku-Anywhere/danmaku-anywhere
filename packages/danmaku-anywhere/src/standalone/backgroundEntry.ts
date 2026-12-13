import { installChromeShim } from './installChromeShim'
import { installMockNetwork } from './mockNetwork'
import { BACKGROUND_READY_EVENT, parseWorkerName } from './session'

const { sessionId, tabUrl } = parseWorkerName(self.name)
const { bus, lifecycle } = installChromeShim({
  role: 'background',
  sessionId,
  tabUrl,
})

installMockNetwork(import.meta.env.VITE_PROXY_URL)

// The shim has to be on globalThis before any background module reads chrome.
await import('@/background/index')
const { seedStandalone, seedStandaloneOptions } =
  await import('./seedStandalone')

const firstRun = await seedStandalone(tabUrl)
if (firstRun) {
  lifecycle.onInstalled.dispatch({ reason: 'install' })
  await seedStandaloneOptions()
} else {
  lifecycle.onStartup.dispatch()
}

bus.emit(BACKGROUND_READY_EVENT, null)
