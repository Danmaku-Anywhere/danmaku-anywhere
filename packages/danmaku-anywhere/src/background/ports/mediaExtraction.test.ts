import { extractMedia } from '@danmaku-anywhere/web-scraper'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { portNames } from '@/common/ports/portNames'
import {
  createPortPair,
  type FakeExtensionRuntimeApi,
} from '@/tests/platform/createFakeExtensionRuntimeApi'
import { installFakePlatform } from '@/tests/platform/createFakePlatform'
import { createFakeTab } from '@/tests/platform/createFakeTab'
import { setupExtractMedia } from './mediaExtraction'

vi.mock('@danmaku-anywhere/web-scraper', () => ({
  extractMedia: vi.fn(),
}))

const mockExtractMedia = vi.mocked(extractMedia)

/**
 * The extract-media port handler bridges a content-script port to the
 * scraper pipeline. Three race conditions can orphan a scraping window:
 *   1. The port disconnects while extractMedia is still awaiting setup,
 *      so the disconnect handler finds no cleanup yet.
 *   2. Two ports from one tab clobber each other in the tab-id-keyed
 *      cleanup map.
 *   3. The 30s safety timer survives disconnect and re-fires cleanup on
 *      a dead port.
 * These tests pin each behaviour: every started extraction has its
 * cleanup invoked exactly once when its port disconnects.
 */

function connectFromTab(tabId: number) {
  const { local, remote } = createPortPair(portNames.extractMedia, {
    tab: createFakeTab({ id: tabId }),
  })
  void runtime.onConnect.dispatch(remote)
  return { contentEnd: local, backgroundEnd: remote }
}

async function disconnectFromTab(port: ReturnType<typeof connectFromTab>) {
  const delivered = new Promise<void>((resolve) => {
    port.backgroundEnd.onDisconnect.addListener(() => resolve())
  })
  port.contentEnd.disconnect()
  await delivered
}

let runtime: FakeExtensionRuntimeApi

describe('setupExtractMedia', () => {
  beforeEach(() => {
    runtime = installFakePlatform().runtime
  })

  afterEach(() => {
    vi.clearAllMocks()
  })

  it('runs cleanup when port disconnects while extractMedia is still awaiting', async () => {
    const cleanup = vi.fn()
    const { promise, resolve } = Promise.withResolvers<() => void>()
    mockExtractMedia.mockReturnValue(promise)

    setupExtractMedia()
    const fake = connectFromTab(42)
    fake.contentEnd.postMessage({
      action: 'extractMedia',
      data: { url: 'https://example.com' },
    })

    await Promise.resolve()
    fake.contentEnd.disconnect()

    resolve(cleanup)
    await vi.waitFor(() => {
      expect(cleanup).toHaveBeenCalledTimes(1)
    })
  })

  it('does not clobber cleanups across concurrent ports from the same tab', async () => {
    const cleanups = [vi.fn(), vi.fn()]
    let callIndex = 0
    mockExtractMedia.mockImplementation(async () => cleanups[callIndex++])

    setupExtractMedia()
    const portA = connectFromTab(42)
    const portB = connectFromTab(42)

    portA.contentEnd.postMessage({
      action: 'extractMedia',
      data: { url: 'https://a.example' },
    })
    portB.contentEnd.postMessage({
      action: 'extractMedia',
      data: { url: 'https://b.example' },
    })

    await vi.waitFor(() => {
      expect(mockExtractMedia).toHaveBeenCalledTimes(2)
    })

    await disconnectFromTab(portA)
    expect(cleanups[0]).toHaveBeenCalledTimes(1)
    expect(cleanups[1]).not.toHaveBeenCalled()

    await disconnectFromTab(portB)
    expect(cleanups[1]).toHaveBeenCalledTimes(1)
  })

  it('does not disconnect a port that is already disconnected on completion', async () => {
    let capturedOnComplete: (() => void) | undefined
    mockExtractMedia.mockImplementation(async (_browser, _url, opts) => {
      capturedOnComplete = opts.onComplete
      return () => {}
    })

    setupExtractMedia()
    const fake = connectFromTab(42)
    fake.contentEnd.postMessage({
      action: 'extractMedia',
      data: { url: 'https://example.com' },
    })

    await vi.waitFor(() => {
      expect(capturedOnComplete).toBeDefined()
    })

    const disconnect = vi.spyOn(fake.backgroundEnd, 'disconnect')
    await disconnectFromTab(fake)

    capturedOnComplete?.()
    expect(disconnect).not.toHaveBeenCalled()
  })
})
