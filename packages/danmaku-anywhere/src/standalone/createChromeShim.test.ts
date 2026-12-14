import { describe, expect, it, vi } from 'vitest'
import { createChromeShim } from './createChromeShim'

/**
 * A background shim and a content shim on one session talk the way Chrome's
 * contexts do: runtime messages from the page reach the background and get
 * its async reply, tab messages from the background reach the page, and the
 * background's storage calls land in the page's storage and come back as
 * change events. A shim on another session hears none of it.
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
})
