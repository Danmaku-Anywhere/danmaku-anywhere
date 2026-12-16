import { serveDevApi } from './devApiForwarder'
import { installStandalonePlatform } from './installStandalonePlatform'
import { installMockNetwork } from './mockNetwork'
import {
  BACKGROUND_FAILED_EVENT,
  BACKGROUND_READY_EVENT,
  parseWorkerName,
} from './session'

const { sessionId, tabUrl } = parseWorkerName(self.name)
const { bus, lifecycle } = installStandalonePlatform({
  role: 'background',
  sessionId,
  tabUrl,
})

installMockNetwork(import.meta.env.VITE_PROXY_URL)

async function start() {
  // The shim has to be installed before any background module reads the platform.
  await import('@/background/index')
  const { container } = await import('@/background/ioc')
  const { attachDevApi } = await import('@/devApi')
  // The preview's storage is a throwaway localStorage, so unlike an installed
  // preview build it lets the dev API write.
  serveDevApi(bus, attachDevApi(container, 'dev'))
  const { markSeeded, seedStandalone, seedState } =
    await import('./seedStandalone')
  const { OptionsUpgradeService } =
    await import('@/common/options/upgrade/OptionsUpgradeService')
  // The seed writes the option stores directly, so an upgrade that read them
  // before the seed would write its stale copy over the preview's entries.
  await container.get(OptionsUpgradeService).ensureUpgraded()

  // Tabs of the same preview share storage. The lock keeps a second tab from
  // seeding again while the first is still installing.
  await navigator.locks.request(
    'danmaku-anywhere-standalone-seed',
    async () => {
      const state = await seedState()
      if (state === 'current') {
        await lifecycle.onStartup.dispatch()
        return
      }
      await seedStandalone(tabUrl)
      if (state === 'outdated') {
        await lifecycle.onStartup.dispatch()
      } else {
        await lifecycle.onInstalled.dispatch({ reason: 'install' })
      }
      await markSeeded()
    }
  )
}

try {
  await start()
  bus.emit(BACKGROUND_READY_EVENT, null)
} catch (error) {
  console.error('[standalone] background failed to start', error)
  bus.emit(
    BACKGROUND_FAILED_EVENT,
    error instanceof Error ? error.message : String(error)
  )
}
