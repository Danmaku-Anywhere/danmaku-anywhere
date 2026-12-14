import { describe, expect, it } from 'vitest'
import {
  createFakeExtensionRuntimeApi,
  createPortPair,
} from './createFakeExtensionRuntimeApi'

describe('createFakeExtensionRuntimeApi', () => {
  it('passes messages and responses as JSON copies', async () => {
    const runtime = createFakeExtensionRuntimeApi()
    const sent = { when: new Date(0), drop: undefined, list: [1] }
    const reply = { ok: true, fn: () => 1 }
    let received: unknown
    runtime.onMessage.addListener((message, _sender, sendResponse) => {
      received = message
      sendResponse(reply)
    })

    const response = await runtime.sendMessage(sent)

    expect(received).toEqual({ when: '1970-01-01T00:00:00.000Z', list: [1] })
    expect(received).not.toBe(sent)
    expect(response).toEqual({ ok: true })
  })

  it('delivers port messages in a later task, as copies', async () => {
    const { local, remote } = createPortPair('test')
    const received: unknown[] = []
    remote.onMessage.addListener((message) => received.push(message))
    const message = { n: 1 }

    local.postMessage(message)
    message.n = 2

    expect(received).toEqual([])
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(received).toEqual([{ n: 1 }])
  })

  it('tells only the receiving end who connected', () => {
    const sender = { id: 'test-extension-id' }

    const { local, remote } = createPortPair('test', sender)

    expect(remote.sender).toEqual(sender)
    expect(local.sender).toBeUndefined()
  })

  it('disconnects a port that nobody is listening for', async () => {
    const runtime = createFakeExtensionRuntimeApi()
    const port = runtime.connect({ name: 'unheard' })
    let disconnected = false
    port.onDisconnect.addListener(() => {
      disconnected = true
    })

    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(disconnected).toBe(true)
  })
})
