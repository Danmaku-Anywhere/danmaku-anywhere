import { describe, expect, it, vi } from 'vitest'
import { createChromeShim } from './createChromeShim'

/**
 * A background shim and a content shim on one session talk the way Chrome's
 * contexts do: runtime messages from the page reach the background and get
 * its async reply, tab messages from the background reach the page, and the
 * background's storage calls land in the page's storage and come back as
 * change events. A navigation in the page moves the background's tab to the
 * new url. A shim on another session hears none of it.
 */

const manifest: chrome.runtime.ManifestV3 = {
  manifest_version: 3,
  name: 'test',
  version: '0.0.0',
}
const tabUrl = 'https://preview.test/'

function createPair(sessionId: string) {
  const background = createChromeShim({
    role: 'background',
    sessionId,
    tabUrl,
    manifest,
  })
  const content = createChromeShim({
    role: 'content',
    sessionId,
    tabUrl,
    manifest,
  })
  return { background: background.platform, content: content.platform }
}

describe('createChromeShim', () => {
  it('reports a page navigation without reload to the background as the tab url', async () => {
    const sessionId = crypto.randomUUID()
    const background = createChromeShim({
      role: 'background',
      sessionId,
      tabUrl,
      manifest,
    })
    const content = createChromeShim({
      role: 'content',
      sessionId,
      tabUrl,
      manifest,
    })
    const updated = new Promise<string | undefined>((resolve) => {
      background.platform.tabs.onUpdated.addListener((_tabId, changeInfo) =>
        resolve(changeInfo.url)
      )
    })

    content.setTabUrl('https://preview.test/watch/show/1/2')

    await expect(updated).resolves.toBe('https://preview.test/watch/show/1/2')
    const [tab] = await background.platform.tabs.query({ active: true })
    expect(tab.url).toBe('https://preview.test/watch/show/1/2')
  })

  it('delivers a page message to the background and returns its async reply', async () => {
    const { background, content } = createPair(crypto.randomUUID())
    background.runtime.onMessage.addListener(
      (message, sender, sendResponse) => {
        setTimeout(() => sendResponse({ echo: message, tab: sender.tab?.id }))
        return true
      }
    )

    await expect(content.runtime.sendMessage({ hello: 1 })).resolves.toEqual({
      echo: { hello: 1 },
      tab: 1,
    })
  })

  it('delivers a background tab message to the page', async () => {
    const { background, content } = createPair(crypto.randomUUID())
    content.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      sendResponse(`page got ${String(message)}`)
    })

    await expect(background.tabs.sendMessage(1, 'ping')).resolves.toBe(
      'page got ping'
    )
  })

  it('rejects a message no context listens for', async () => {
    const { content } = createPair(crypto.randomUUID())

    await expect(content.runtime.sendMessage('nobody')).rejects.toThrow(
      'Receiving end does not exist'
    )
  })

  it('stores background writes in the page and reports them back', async () => {
    const { background, content } = createPair(crypto.randomUUID())
    const changed = vi.fn()
    background.storage.local.onChanged.addListener(changed)

    await background.storage.local.set({ shimKey: 42 })

    await expect(content.storage.local.get('shimKey')).resolves.toEqual({
      shimKey: 42,
    })
    await vi.waitFor(() => {
      expect(changed).toHaveBeenCalledWith({
        shimKey: { newValue: 42 },
      })
    })
  })

  it('keeps sessions apart', async () => {
    const first = createPair(crypto.randomUUID())
    const second = createPair(crypto.randomUUID())
    const heard = vi.fn()
    second.background.runtime.onMessage.addListener(heard)
    first.background.runtime.onMessage.addListener(
      (_message, _sender, sendResponse) => {
        sendResponse('first')
      }
    )

    await expect(first.content.runtime.sendMessage('hi')).resolves.toBe('first')
    expect(heard).not.toHaveBeenCalled()
  })

  it('connects a page port to the background and carries messages both ways', async () => {
    const { background, content } = createPair(crypto.randomUUID())
    const atBackground: unknown[] = []
    let tabId: number | undefined
    background.runtime.onConnect.addListener((port) => {
      tabId = port.sender?.tab?.id
      port.onMessage.addListener((message) => {
        atBackground.push(message)
        port.postMessage({ echo: message })
      })
    })
    const atPage: unknown[] = []

    const port = content.runtime.connect({ name: 'extractMedia' })
    port.onMessage.addListener((message) => atPage.push(message))
    port.postMessage('hello')

    await vi.waitFor(() => {
      expect(atPage).toEqual([{ echo: 'hello' }])
    })
    expect(atBackground).toEqual(['hello'])
    expect(tabId).toBe(1)
  })

  it('tells the other end when a port disconnects', async () => {
    const { background, content } = createPair(crypto.randomUUID())
    let disconnected = false
    background.runtime.onConnect.addListener((port) => {
      port.onDisconnect.addListener(() => {
        disconnected = true
      })
      port.postMessage('ready')
    })
    const port = content.runtime.connect({ name: 'contentPing' })
    await new Promise<void>((resolve) => {
      port.onMessage.addListener(() => resolve())
    })

    port.disconnect()

    await vi.waitFor(() => {
      expect(disconnected).toBe(true)
    })
    expect(() => port.postMessage('late')).toThrow('disconnected')
  })

  it('disconnects a page port when the background is not listening', async () => {
    const { content } = createPair(crypto.randomUUID())
    let disconnected = false

    const port = content.runtime.connect({ name: 'unheard' })
    port.onDisconnect.addListener(() => {
      disconnected = true
    })

    await vi.waitFor(() => {
      expect(disconnected).toBe(true)
    })
  })
})
