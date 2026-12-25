import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { EnvironmentType } from '@/common/environment/context'

/**
 * Runs the real recorder against a jsdom page and reads what it uploads. Every
 * piece of page content below contains "leak", so one search over the payloads
 * covers all of them.
 */

const options = vi.hoisted(() => ({
  data: { enableAnalytics: true, id: 'test-user' },
}))

vi.mock('@/common/options/extensionOptions/useExtensionOptions', () => ({
  useExtensionOptions: () => ({ data: options.data }),
}))

const PAGE_HEAD = `
  <title>leak-title</title>
  <meta property="og:title" content="leak-og-title">
  <script type="application/ld+json">
    {"@type":"Article","headline":"leak-headline","creator":"leak-creator"}
  </script>
`

const PAGE_BODY = `
  <h1>leak-heading</h1>
  <a id="link" href="https://example.com/leak-href?q=leak-href-query">leak-link-text</a>
  <div contenteditable="true">leak-editable</div>
  <input id="name" placeholder="leak-placeholder" value="leak-value">
  <input name="passcode" placeholder="leak-code-placeholder">
  <input type="image" src="https://example.com/leak-input-image.png">
  <img src="https://example.com/leak-image.png" alt="leak-alt">
  <video poster="https://example.com/leak-poster.png"></video>
  <div style="background-image: url(https://example.com/leak-background.png)"></div>
  <iframe srcdoc="<p>leak-srcdoc</p>"></iframe>
  <track label="leak-label">
  <style>/* don't */ h1::after { content: 'leak-css'; background: url(leak-css.png) }</style>
`

let uploads: string[]
let root: Root
let container: HTMLElement
let stopRecorder: () => void

class FakeXhr {
  status = 0
  readyState = 0
  withCredentials = false
  open = vi.fn()
  setRequestHeader = vi.fn()
  send(body: string) {
    uploads.push(body)
  }
}

async function setup(type: EnvironmentType) {
  vi.resetModules()
  const { clarity } = await import('clarity-js')
  const { EnvironmentContext } = await import('@/common/environment/context')
  const { getTrackingService } =
    await import('@/common/telemetry/getTrackingService')
  const { useSetupTracking } =
    await import('@/common/telemetry/useSetupTracking')
  stopRecorder = clarity.stop

  function Harness() {
    useSetupTracking()
    return null
  }

  function render() {
    act(() => {
      root.render(
        <EnvironmentContext value={{ environment: 'test', type }}>
          <Harness />
        </EnvironmentContext>
      )
    })
  }

  function setAnalytics(enableAnalytics: boolean) {
    options.data = { ...options.data, enableAnalytics }
    render()
  }

  render()
  return { getTrackingService, setAnalytics }
}

async function uploaded() {
  await vi.waitFor(
    () => {
      expect(uploads.length).toBeGreaterThan(0)
    },
    { timeout: 5000 }
  )
  return uploads.join('\n')
}

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function change(input: HTMLInputElement, value: string) {
  input.value = value
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('XMLHttpRequest', FakeXhr)
  vi.stubGlobal('CompressionStream', undefined)
  document.elementFromPoint = () => null
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; max-age=0; path=/`
  }
  uploads = []
  options.data = { enableAnalytics: true, id: 'test-user' }
  window.history.replaceState(null, '', '/watch?q=leak-query#leak-fragment')
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(
    'https://example.com/search?q=leak-referrer'
  )
  document.head.innerHTML = PAGE_HEAD
  document.body.innerHTML = PAGE_BODY
  container = document.createElement('div')
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => {
    root.unmount()
  })
  stopRecorder()
  vi.useRealTimers()
})

describe('analytics on a web page', () => {
  it('uploads the page structure and address without any page content', async () => {
    await setup('controller')
    document.querySelector<HTMLElement>('#link')?.click()
    window.dispatchEvent(
      new ErrorEvent('error', {
        message: 'leak-error',
        filename: 'https://example.com/app.js?v=leak-script-query',
      })
    )

    const payload = await uploaded()

    expect(payload).toContain('/watch')
    expect(payload).toContain('H1')
    expect(payload.match(/leak-[\w-]+/g) ?? []).toEqual([])
  })

  it('uploads nothing derived from what is typed into the page', async () => {
    await setup('controller')
    await uploaded()
    uploads = []

    change(document.querySelector('#name') as HTMLInputElement, 'leak-typed-a')
    const first = await uploaded()
    uploads = []
    change(document.querySelector('#name') as HTMLInputElement, 'leak-typed-b')
    const second = await uploaded()

    const changeEvents = [first, second].map((payload) =>
      JSON.parse(payload)
        .a.filter((event: unknown[]) => event[1] === 42)
        .map((event: unknown[]) => event.slice(2))
    )
    expect(changeEvents[0]).toHaveLength(1)
    expect(changeEvents[0]).toEqual(changeEvents[1])
    expect(first).not.toContain('leak')
  })

  it('names an event without the values that came from the page', async () => {
    const { getTrackingService } = await setup('controller')
    getTrackingService().track('mediaChange', { title: 'leak-media-title' })

    const payload = await uploaded()

    expect(payload).toContain('mediaChange')
    expect(payload).not.toContain('leak-media-title')
  })
})

describe('analytics in the popup', () => {
  it('still uploads the popup content and event values', async () => {
    const { getTrackingService } = await setup('popup')
    getTrackingService().track('search', { keyword: 'popup-keyword' })

    const payload = await uploaded()

    expect(payload).toContain('leak-heading')
    expect(payload).toContain('popup-keyword')
  })
})

describe('turning analytics off', () => {
  async function useThePage() {
    document.body.append(document.createElement('section'))
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    document.querySelector<HTMLElement>('#link')?.click()
    await wait(1500)
  }

  it('stops the uploads without a reload', async () => {
    const { setAnalytics } = await setup('controller')
    await uploaded()

    setAnalytics(false)
    uploads = []
    await useThePage()

    expect(uploads).toEqual([])
  })

  it('stops a recorder that is about to restart after a navigation', async () => {
    const { setAnalytics } = await setup('controller')
    await uploaded()

    window.history.pushState(null, '', '/next')
    setAnalytics(false)
    uploads = []
    await useThePage()

    expect(uploads).toEqual([])
  })

  it('stops a recorder that is waiting for an idle user to come back', async () => {
    vi.useFakeTimers()
    const { setAnalytics } = await setup('controller')
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    uploads = []
    await vi.advanceTimersByTimeAsync(10 * 60 * 1000)
    expect(uploads).toEqual([])

    setAnalytics(false)
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(60 * 1000)

    expect(uploads).toEqual([])
  })

  it('records again once it is turned back on', async () => {
    const { setAnalytics } = await setup('controller')
    await uploaded()
    setAnalytics(false)
    uploads = []

    setAnalytics(true)

    expect(await uploaded()).toContain('userId')
  })

  it('never starts the recorder when it was off from the beginning', async () => {
    options.data = { ...options.data, enableAnalytics: false }
    await setup('controller')
    await useThePage()

    expect(uploads).toEqual([])
    expect(document.cookie).not.toContain('_cl')
  })
})
