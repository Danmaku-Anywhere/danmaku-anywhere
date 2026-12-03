import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { MountConfigService } from '@/common/options/mountConfig/service'
import { OptionsUpgradeService } from '@/common/options/upgrade/OptionsUpgradeService'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { LoadInitialData } from './LoadInitialData'

/**
 * The controller re-checks the site's mount config whenever the page navigates
 * without a reload, as single-page sites do. Navigating to a page the config
 * does not cover unmounts the controller, and navigating back mounts it again,
 * with no other render in between, whether or not the browser has the
 * Navigation API.
 */

const startUrl = window.location.href
const navigation = new EventTarget()

let root: Root | undefined

function navigateTo(path: string) {
  window.history.pushState(null, '', path)
  navigation.dispatchEvent(new Event('currententrychange'))
}

function renderController(element: HTMLElement) {
  root = createRoot(element)
  root.render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback="loading">
        <LoadInitialData>controller</LoadInitialData>
      </Suspense>
    </QueryClientProvider>
  )
}

beforeEach(async () => {
  window.history.replaceState(null, '', '/watch/1')
  await createUpgradeContainer({ ready: false })
    .get(OptionsUpgradeService)
    .upgrade()
  await createUpgradeContainer()
    .get(MountConfigService)
    .create({
      name: 'watch pages',
      patterns: [`${window.location.origin}/watch/*`],
      mediaQuery: 'video',
      enabled: true,
      mode: 'manual',
    })
})

afterEach(() => {
  root?.unmount()
  root = undefined
  window.history.replaceState(null, '', startUrl)
})

it.each([
  ['with the Navigation API', navigation],
  ['without the Navigation API', undefined],
])(
  'follows navigation between covered and uncovered pages %s',
  async (_, api) => {
    vi.stubGlobal('navigation', api)
    const element = document.createElement('div')
    renderController(element)
    await vi.waitFor(() => {
      expect(element.textContent).toBe('controller')
    })

    navigateTo('/browse')
    await vi.waitFor(
      () => {
        expect(element.textContent).toBe('')
      },
      { timeout: 3000 }
    )

    navigateTo('/watch/2')
    await vi.waitFor(
      () => {
        expect(element.textContent).toBe('controller')
      },
      { timeout: 3000 }
    )
  }
)
