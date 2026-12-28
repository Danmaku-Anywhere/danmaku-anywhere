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
  <base href="https://example.com/leak-base/">
  <link rel="stylesheet" href="https://example.com/style.css?token=leak-css-token">
  <link rel="stylesheet" href="data:text/css,leak-css-data">
  <link rel="canonical" href="https://example.com/leak-canonical">
`

const PAGE_BODY = String.raw`
  <h1>leak-heading</h1>
  <a id="link" href="https://example.com/leak-href?q=leak-href-query">leak-link-text</a>
  <div contenteditable="true">leak-editable</div>
  <input id="name" placeholder="leak-placeholder" value="leak-value">
  <input name="passcode" placeholder="leak-code-placeholder">
  <input type="image" src="https://example.com/leak-input-image.png">
  <img src="https://example.com/leak-image.png" alt="leak-alt">
  <video poster="https://example.com/leak-poster.png"></video>
  <div style="background-image: url(https://example.com/leak-background.png)"></div>
  <div style="background: url(https://example.com/a\)leak-unclosed-address"></div>
  <div style='background: url("https://example.com/a)leak-unclosed-quote'></div>
  <iframe srcdoc="<p>leak-srcdoc</p>"></iframe>
  <track label="leak-label">
  <h2 id="leak-id">Early life</h2>
  <div data-clarity-unmask="true"><p>leak-unmasked</p></div>
  <div data-clarity-region="leak-region"><button id="in-region">Go</button></div>
  <svg>
    <title>leak-svg-title</title>
    <path fill="url(https://example.com/leak-fill?q=1#a)" />
  </svg>
  <div style="--name: leak-property; color: red" *if="leak-template"></div>
  <button id="styled" class="card--wide:hover before:content-['leak-class-text'] bg-[url(https://example.com/a/long/way/to/leak-class-image.png)] [--label:leak-class-property] flex">
    Styled
  </button>
  <style>
    /* don't */
    h1::after { content: 'leak-css'; background: url(leak-css-image.png) }
    q::before { content: "\"" }
    q::after { content: "leak-after-escape" }
    i { background: url( "https://example.com/a)leak-parenthesis.png" ) }
    b { background: url(https://example.com/a\)leak-escaped.png) }
    :root { --title: leak-variable; --nested: { a: b; leak-nested }; --last: leak-last }
    .card--wide:hover { --Größe : leak-unicode; padding: 7px }
    :host { --da-text: #123456 }
  </style>
  <style id="sheet">h1::before { content: "leak-sheet-rule" }</style>
`

const replaceSync = CSSStyleSheet.prototype.replaceSync

let uploads: string[]
let uploadAddresses: string[]
let serverResponse: string
let root: Root
let container: HTMLElement
let stopRecorder: () => void

class FakeXhr {
  status = 200
  readyState = 4
  responseText = serverResponse
  onreadystatechange?: () => void
  setRequestHeader = vi.fn()
  open(_method: string, address: string) {
    uploadAddresses.push(address)
  }
  send(body: string) {
    uploads.push(body)
    this.onreadystatechange?.()
  }
}

class FakePerformanceObserver {
  static supportedEntryTypes = ['resource']
  disconnect = vi.fn()
  constructor(
    private callback: (list: { getEntries: () => object[] }) => void
  ) {}
  observe() {
    const name = 'https://leak-host.example.com/a.js'
    this.callback({ getEntries: () => [{ entryType: 'resource', name }] })
  }
}

class FakeKeyframeEffect {
  constructor(public target: Element | null) {}
  getKeyframes() {
    return [{ backgroundImage: 'url(https://example.com/leak-keyframe.png)' }]
  }
  getTiming() {
    return { duration: 100 }
  }
}

function stubAnimation() {
  // Clarity replaces these methods, so each test needs a class of its own.
  class FakeAnimation {
    constructor(public effect: FakeKeyframeEffect) {}
    play() {
      return undefined
    }
  }
  vi.stubGlobal('KeyframeEffect', FakeKeyframeEffect)
  vi.stubGlobal('Animation', FakeAnimation)
  return function animate(selector: string) {
    const target = document.querySelector(selector)
    new FakeAnimation(new FakeKeyframeEffect(target)).play()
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

function clearCookies() {
  for (const cookie of document.cookie.split('; ')) {
    document.cookie = `${cookie.split('=')[0]}=; max-age=0; path=/`
  }
}

function leaks(payload: string) {
  return [...new Set(payload.match(/leak-[\w-]+/g) ?? [])]
}

function clickedClasses(payload: string) {
  return payload.split('\n').flatMap((upload) =>
    JSON.parse(upload)
      .a.filter((event: unknown[]) => event[1] === 9)
      .map((event: unknown[]) => event[18])
  )
}

// jsdom gives the frame its address but never loads a document into it.
function addFrame(address: string) {
  const frame = document.createElement('iframe')
  frame.src = address
  document.body.append(frame)
  const page = frame.contentDocument as Document
  vi.spyOn(page, 'readyState', 'get').mockReturnValue('complete')
  const html = page.createElement('html')
  html.innerHTML = '<head></head><body class="framed-section"></body>'
  page.append(html)
}

function usePage() {
  document.querySelector<HTMLElement>('#link')?.click()
  document.querySelector<HTMLElement>('#leak-id')?.click()
  document.querySelector<HTMLElement>('#in-region')?.click()
  document.querySelector<HTMLElement>('#styled')?.click()
  window.dispatchEvent(
    new ErrorEvent('error', {
      message: 'leak-error',
      filename: 'https://example.com/app.js?v=leak-script-query',
    })
  )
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
  vi.stubGlobal('PerformanceObserver', FakePerformanceObserver)
  document.elementFromPoint = () => null
  clearCookies()
  // Clarity hooks this method once per window, and vi.resetModules() leaves the
  // hook tied to the recorder of an earlier test.
  CSSStyleSheet.prototype.replaceSync = replaceSync
  Reflect.deleteProperty(Reflect.get(window, '__clr') ?? {}, 'replaceSync')
  uploads = []
  uploadAddresses = []
  serverResponse = ''
  options.data = { enableAnalytics: true, id: 'test-user' }
  window.history.replaceState(
    null,
    '',
    `${window.location.origin}/watch?q=leak-query#leak-fragment`
  )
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
  document.adoptedStyleSheets = []
  vi.useRealTimers()
})

describe('analytics on a web page', () => {
  it('uploads the page structure and address without any page content', async () => {
    await setup('controller')
    usePage()

    const payload = await uploaded()

    expect(payload).toContain('/watch')
    expect(payload).toContain('H1')
    expect(leaks(payload)).toEqual([])
  })

  it('keeps the class names and layout styles a replay needs', async () => {
    await setup('controller')
    usePage()

    const payload = await uploaded()

    expect(payload).toContain('[--label:] flex"')
    expect(clickedClasses(payload)).toContain(
      'card--wide:hover before:content-[""] bg-[url()] [-'
    )
    expect(payload).toContain('.card--wide:hover { --Größe :; padding: 7px }')
    expect(payload).toContain('--da-text: #123456')
  })

  it('redacts a stylesheet that a script adds and replaces', async () => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync('i { content: "leak-adopted"; color: blue }')
    document.adoptedStyleSheets = [sheet]
    await setup('controller')
    const initial = await uploaded()
    expect(initial).toContain('color: blue')
    expect(leaks(initial)).toEqual([])
    uploads = []

    sheet.replaceSync('b { content: "leak-replaced"; color: red }')
    usePage()

    const payload = await uploaded()
    expect(payload).toContain('color: red')
    expect(leaks(payload)).toEqual([])
  })

  it('reads an unclosed address in a style without blocking the page', async () => {
    const broken = document.createElement('div')
    broken.setAttribute('style', `background: url(${' '.repeat(3000)}`)
    document.body.append(broken)
    await setup('controller')

    expect(await uploaded()).toContain('background: url()')
  })

  it('leaves out the address of a frame from the same site', async () => {
    addFrame('/leak-frame')
    await setup('controller')

    const payload = await uploaded()

    expect(payload).toContain('framed-section')
    expect(leaks(payload)).toEqual([])
  })

  it('leaves out the keyframes of an animation', async () => {
    const animate = stubAnimation()
    await setup('controller')
    await uploaded()
    uploads = []

    animate('#link')
    usePage()

    expect(leaks(await uploaded())).toEqual([])
  })

  it('ignores an upload address that the page puts in the session cookie', async () => {
    document.cookie = `_clsk=session^${Date.now()}^1^1^collect^evil.test; path=/`
    await setup('controller')
    await uploaded()

    expect([...new Set(uploadAddresses)]).toEqual([
      'https://m.clarity.ms/collect',
    ])
  })

  it('reports its own failures without their message', async () => {
    const broken = document.createElement('p')
    Object.defineProperty(broken, 'attributes', {
      get() {
        throw new RangeError('leak-failure')
      },
    })
    document.body.append(broken)
    await setup('controller')

    const payload = await uploaded()
    expect(payload).toContain('RangeError')
    expect(leaks(payload)).toEqual([])
  })

  it('ignores server commands that read the page or load a script into it', async () => {
    serverResponse = [
      'EXTRACT 1|h1 {"1":"h1"}',
      'MODULE https://example.com/module.js 1',
    ].join('\n')
    await setup('controller')
    await uploaded()
    uploads = []
    usePage()

    expect(leaks(await uploaded())).toEqual([])
    expect(document.querySelector('script[src]')).toBeNull()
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
    addFrame('/leak-frame')
    const animate = stubAnimation()
    const { getTrackingService } = await setup('popup')
    getTrackingService().track('search', { keyword: 'popup-keyword' })
    usePage()
    await uploaded()
    animate('#link')
    await vi.waitFor(() => {
      expect(uploads.join()).toContain('leak-keyframe')
    }, 5000)

    const payload = await uploaded()

    expect(payload).toContain('popup-keyword')
    expect(leaks(payload)).toEqual(
      expect.arrayContaining([
        'leak-query',
        'leak-title',
        'leak-og-title',
        'leak-headline',
        'leak-referrer',
        'leak-heading',
        'leak-link-text',
        'leak-href',
        'leak-image',
        'leak-poster',
        'leak-id',
        'leak-region',
        'leak-unmasked',
        'leak-fill',
        'leak-css',
        'leak-sheet-rule',
        'leak-error',
        'leak-host',
        'leak-frame',
      ])
    )
  })
})

describe('turning analytics off', () => {
  async function useThePage() {
    document.body.append(document.createElement('section'))
    document.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }))
    document.querySelector<HTMLElement>('#link')?.click()
    await wait(1500)
  }

  it('stops the uploads without a reload and drops what was not sent yet', async () => {
    const { setAnalytics } = await setup('controller')
    await uploaded()
    uploads = []
    document.querySelector<HTMLElement>('#link')?.click()

    setAnalytics(false)
    await useThePage()

    expect(uploads).toEqual([])
  })

  it('stops a recorder that is about to restart after a navigation', async () => {
    const { setAnalytics } = await setup('controller')
    await uploaded()

    window.history.pushState(null, '', `${window.location.origin}/next`)
    uploads = []
    setAnalytics(false)
    clearCookies()
    await useThePage()

    expect(uploads).toEqual([])
    expect(document.cookie).not.toContain('_cl')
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
