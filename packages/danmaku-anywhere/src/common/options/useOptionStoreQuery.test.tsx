import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fakeBrowser } from '@webext-core/fake-browser'
import { Component, type ReactNode, Suspense } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { queryClient } from '@/common/queries/queryClient'
import { createUpgradeContainer } from '@/tests/createUpgradeContainer'
import { enforceSyncQuota } from '@/tests/syncQuota'
import type { DanmakuOptions } from './danmakuOptions/constant'
import { DanmakuOptionsService } from './danmakuOptions/service'
import { useDanmakuOptions } from './danmakuOptions/useDanmakuOptions'
import type { ProviderConfig } from './providerConfig/schema'
import { useProviderConfig } from './providerConfig/useProviderConfig'
import { OptionsUpgradeService } from './upgrade/OptionsUpgradeService'

/**
 * An option hook suspends until every option store is upgraded, wherever it
 * renders, so a root without the readiness gate never reads a store in its
 * old shape. The danmaku options hook reads and writes the logical store
 * whatever items it is split over, and waits out a split store that does not
 * add up yet instead of failing.
 */

function config(name: string): ProviderConfig {
  return {
    id: 'dandanplay',
    manifestId: 'dandanplay',
    name,
    enabled: true,
    configValues: {},
  }
}

function ConfigNames() {
  const { configs } = useProviderConfig()
  return <span>{configs.map((c) => c.name).join(',')}</span>
}

let root: Root | undefined

afterEach(() => {
  root?.unmount()
  root = undefined
  queryClient.clear()
})

it('suspends an option hook rendered outside the gate until the stores are upgraded', async () => {
  await fakeBrowser.storage.sync.set({
    providerConfig: { data: [config('stored config')], version: 4 },
  })
  const element = document.createElement('div')
  root = createRoot(element)

  root.render(
    <QueryClientProvider client={new QueryClient()}>
      <Suspense fallback="loading">
        <ConfigNames />
      </Suspense>
    </QueryClientProvider>
  )
  await vi.waitFor(() => {
    expect(element.textContent).toBe('loading')
  })
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(element.textContent).toBe('loading')

  await createUpgradeContainer({ ready: false })
    .get(OptionsUpgradeService)
    .upgrade()

  await vi.waitFor(() => {
    expect(element.textContent).toBe('stored config')
  })
})

let saveDanmakuOptions: ((options: DanmakuOptions) => Promise<void>) | undefined

function FilterCount() {
  const { data, partialUpdate } = useDanmakuOptions()
  saveDanmakuOptions = partialUpdate
  return <span>{data.filters.length}</span>
}

class ErrorText extends Component<{ children: ReactNode }> {
  override state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  override render() {
    return this.state.failed ? 'error' : this.props.children
  }
}

// The app's client, which applies a mutation's invalidations and follows
// storage changes.
function renderFilterCount() {
  const element = document.createElement('div')
  root = createRoot(element)
  root.render(
    <QueryClientProvider client={queryClient}>
      <ErrorText>
        <Suspense fallback="loading">
          <FilterCount />
        </Suspense>
      </ErrorText>
    </QueryClientProvider>
  )
  return element
}

function filters(count: number): DanmakuOptions['filters'] {
  return Array.from({ length: count }, (_, index) => {
    return { type: 'text', value: `blocked phrase ${index}`, enabled: true }
  })
}

it('saves a block list larger than one sync item through the danmaku options hook', async () => {
  enforceSyncQuota()
  await createUpgradeContainer({ ready: false })
    .get(OptionsUpgradeService)
    .upgrade()
  const element = renderFilterCount()
  await vi.waitFor(() => {
    expect(element.textContent).toBe('0')
  })

  const current = await createUpgradeContainer()
    .get(DanmakuOptionsService)
    .get()
  await saveDanmakuOptions?.({ ...current, filters: filters(800) })

  await vi.waitFor(() => {
    expect(element.textContent).toBe('800')
  })
})

it('waits for a split store whose chunks do not add up yet instead of failing', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  await createUpgradeContainer({ ready: false })
    .get(OptionsUpgradeService)
    .upgrade()
  const service = createUpgradeContainer().get(DanmakuOptionsService)
  await service.update({ filters: filters(800) })
  const lastChunk = 'danmakuOptions.filters.1'
  const stored = (await fakeBrowser.storage.sync.get(lastChunk))[lastChunk]
  expect(stored).toBeTypeOf('string')
  await fakeBrowser.storage.sync.set({ [lastChunk]: 'torn' })
  // Retries only delay the error boundary by a few seconds.
  const defaults = queryClient.getDefaultOptions()
  queryClient.setDefaultOptions({ queries: { retry: false } })
  onTestFinished(() => queryClient.setDefaultOptions(defaults))

  const element = renderFilterCount()
  await new Promise((resolve) => setTimeout(resolve, 100))
  expect(element.textContent).toBe('loading')

  await fakeBrowser.storage.sync.set({ [lastChunk]: stored })

  await vi.waitFor(() => {
    expect(element.textContent).toBe('800')
  })
})
