import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ElementHandle, Frame, Locator, Page } from '@playwright/test'
import { uiText } from '../setup/i18n'

const FRAME_S = 0.016
const REST_S = 0.2

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const SITES_ROOT = path.join(__dirname, '..', 'fixtures', 'sites')

export interface OpenOptions {
  // Same-origin sub-resources to serve, keyed by path under the host URL's
  // origin (e.g. 'iframe-inner.html'), valued by fixture filename.
  extraFixtures?: Record<string, string>
}

type BoundingBox = Awaited<ReturnType<Locator['boundingBox']>>

export type ShadowPlayerFullscreenTarget = 'inner' | 'host'

// What native-video-shadow.html keeps on window once its player is upgraded.
interface ShadowPlayerWindow {
  shadowPlayer: {
    root: ShadowRoot
    player: HTMLElement
    fullscreenTarget: HTMLElement
    video: HTMLVideoElement
    button: HTMLButtonElement
  }
}

export class IntegrationPage {
  private videoFrame: Frame | null = null
  private iframeSelector: string | null = null
  private closedShadowPlayer = false

  constructor(private readonly page: Page) {}

  async open(
    url: string,
    fixtureFile: string,
    options: OpenOptions = {}
  ): Promise<void> {
    this.videoFrame = null
    this.iframeSelector = null
    this.closedShadowPlayer = false

    const html = readFileSync(path.join(SITES_ROOT, fixtureFile), 'utf-8')
    await this.page.route(url, async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: html,
      })
    })
    const origin = new URL(url).origin
    for (const [pathSuffix, fixture] of Object.entries(
      options.extraFixtures ?? {}
    )) {
      const extraUrl = new URL(pathSuffix, origin).href
      const body = readFileSync(path.join(SITES_ROOT, fixture), 'utf-8')
      await this.page.route(extraUrl, async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'text/html; charset=utf-8',
          body,
        })
      })
    }
    await this.page.goto(url)
  }

  // After this, video methods target the <video> inside the named iframe.
  async useIframeVideo(iframeSelector: string): Promise<void> {
    const handle = await this.page.waitForSelector(iframeSelector)
    const frame = await handle.contentFrame()
    if (!frame) {
      throw new Error(
        `IntegrationPage.useIframeVideo: iframe '${iframeSelector}' has no contentFrame`
      )
    }
    this.videoFrame = frame
    this.iframeSelector = iframeSelector
  }

  // Fixture pages that model an SPA expose window.switchView().
  async switchView(): Promise<void> {
    await this.page.evaluate(() => {
      const spa = window as unknown as { switchView?: () => void }
      if (!spa.switchView) {
        throw new Error(
          'IntegrationPage.switchView: fixture has no switchView()'
        )
      }
      spa.switchView()
    })
  }

  // The XPath integration watches this node's text, so editing it plays the
  // part of an SPA moving to another episode.
  async setEpisodeText(text: string): Promise<void> {
    await this.page.evaluate((value) => {
      const episode = document.querySelector('[data-testid="da-episode"]')
      if (!episode) {
        throw new Error('IntegrationPage.setEpisodeText: no episode node')
      }
      episode.textContent = value
    }, text)
  }

  async setTitleText(text: string): Promise<void> {
    await this.page.evaluate((value) => {
      const title = document.querySelector('[data-testid="da-title"]')
      if (!title) {
        throw new Error('IntegrationPage.setTitleText: no title node')
      }
      title.textContent = value
    }, text)
  }

  // Element fullscreen needs a user gesture, so this clicks a page button
  // that requests it rather than calling requestFullscreen from evaluate.
  async enterIframeFullscreen(): Promise<void> {
    if (!this.iframeSelector) {
      throw new Error('IntegrationPage.enterIframeFullscreen: no iframe in use')
    }
    await this.page.evaluate((selector) => {
      const button = document.createElement('button')
      button.textContent = 'fullscreen iframe'
      button.dataset.testid = 'da-fullscreen-iframe'
      button.style.cssText = 'position:fixed;top:8px;right:8px;z-index:1'
      button.addEventListener('click', () => {
        void document.querySelector(selector)?.requestFullscreen()
      })
      document.body.appendChild(button)
    }, this.iframeSelector)
    await this.page.getByTestId('da-fullscreen-iframe').click()
    await this.page.waitForFunction(
      () => document.fullscreenElement?.nodeName === 'IFRAME'
    )
  }

  async enterPlayerFullscreen(): Promise<void> {
    await this.page.getByTestId('da-player-fullscreen').click()
    await this.page.waitForFunction(() => document.fullscreenElement !== null)
  }

  async exitFullscreen(): Promise<void> {
    await this.page.evaluate(() => document.exitFullscreen())
    await this.page.waitForFunction(() => document.fullscreenElement === null)
  }

  // native-video-shadow.html defines its player element on demand, so the
  // shadow root holding the video is attached to a host already in the page.
  // Locators cannot reach into a closed root, so after a closed upgrade the
  // video methods go through the element handle the fixture keeps on window.
  async upgradeShadowPlayer(
    mode: ShadowRootMode = 'open',
    fullscreenTarget: ShadowPlayerFullscreenTarget = 'inner'
  ): Promise<void> {
    await this.page.evaluate(
      ([rootMode, target]) => {
        const fixture = window as unknown as {
          upgradePlayer?: (
            mode: ShadowRootMode,
            fullscreenTarget: ShadowPlayerFullscreenTarget
          ) => void
        }
        if (!fixture.upgradePlayer) {
          throw new Error(
            'IntegrationPage.upgradeShadowPlayer: fixture has no upgradePlayer()'
          )
        }
        fixture.upgradePlayer(rootMode, target)
      },
      [mode, fullscreenTarget] as const
    )
    this.closedShadowPlayer = mode === 'closed'
  }

  // An element in fullscreen inside the host's shadow root is only reported
  // by that root; document.fullscreenElement says the host.
  async enterShadowPlayerFullscreen(): Promise<void> {
    const button = await this.shadowPlayerPart('button')
    await button.click()
    await this.page.waitForFunction(() => {
      const { shadowPlayer } = window as unknown as ShadowPlayerWindow
      const target = shadowPlayer.fullscreenTarget
      return (
        document.fullscreenElement === target ||
        shadowPlayer.root.fullscreenElement === target
      )
    })
  }

  // In fullscreen the overlay is moved into the shadow tree of the player,
  // which for a closed root is out of reach of locators.
  async overlayBoxInShadowFullscreen(
    selector: '[data-danmu-container]' | '.da-danmaku'
  ): Promise<BoundingBox | null> {
    const handle = await this.page.evaluateHandle((sel) => {
      const { shadowPlayer } = window as unknown as ShadowPlayerWindow
      const overlay = shadowPlayer.root.querySelector(
        '#danmaku-anywhere-player'
      )
      return (
        overlay?.querySelector(sel) ??
        overlay?.shadowRoot?.querySelector(sel) ??
        null
      )
    }, selector)
    const element = handle.asElement()
    if (!element) {
      return null
    }
    return element.boundingBox()
  }

  private async shadowPlayerPart(
    part: 'video' | 'button'
  ): Promise<ElementHandle<HTMLElement>> {
    const handle = await this.page.evaluateHandle((name) => {
      const { shadowPlayer } = window as unknown as ShadowPlayerWindow
      return shadowPlayer[name]
    }, part)
    return handle as ElementHandle<HTMLElement>
  }

  private async videoHandle(): Promise<ElementHandle<HTMLVideoElement>> {
    if (this.closedShadowPlayer) {
      return (await this.shadowPlayerPart(
        'video'
      )) as ElementHandle<HTMLVideoElement>
    }
    return (await this.video().elementHandle()) as ElementHandle<HTMLVideoElement>
  }

  async videoBox(): Promise<BoundingBox | null> {
    return (await this.videoHandle()).boundingBox()
  }

  // Outside an element in fullscreen the page is inert, and an inert button
  // drops out of the accessibility tree while still being drawn.
  floatingButton({ includeInert = false } = {}): Locator {
    return this.page
      .getByRole('button', { includeHidden: includeInert })
      .and(this.page.getByTestId('floating-button'))
  }

  // The drawn part of the edge button. The button itself is only its hit area.
  edgeButtonFace(): Locator {
    return this.page.getByTestId('floating-button').locator('> span')
  }

  floatingButtonMenu(): Locator {
    return this.page.getByRole('menu')
  }

  async dragFloatingButton(to: { x: number; y: number }): Promise<void> {
    const box = await this.floatingButton().boundingBox()
    if (!box) {
      throw new Error('IntegrationPage.dragFloatingButton: button not laid out')
    }
    await this.page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await this.page.mouse.down()
    await this.page.mouse.move(to.x, to.y, { steps: 8 })
    await this.page.mouse.up()
  }

  controllerWindow(): Locator {
    return this.page.getByTestId('controller-window')
  }

  async grabControllerWindow(): Promise<{ x: number; y: number }> {
    const box = await this.controllerWindow().boundingBox()
    if (!box) {
      throw new Error('IntegrationPage.grabControllerWindow: not laid out')
    }
    const x = box.x + box.width / 2
    const y = box.y + 20
    await this.page.mouse.move(x, y)
    await this.page.mouse.down()
    return { x, y }
  }

  async dragControllerWindow(by: { x: number; y: number }): Promise<void> {
    const { x, y } = await this.grabControllerWindow()
    // The window does not follow the move that starts a drag.
    await this.page.mouse.move(x + 1, y)
    await this.page.mouse.move(x + 1 + by.x, y + by.y, { steps: 10 })
    await this.page.mouse.up()
  }

  async unmountFromControllerWindow(): Promise<void> {
    await this.controllerWindow()
      .getByRole('button', { name: uiText('danmaku.unmount') })
      .click()
  }

  async openControllerTab(name: RegExp): Promise<void> {
    await this.page.keyboard.press('Alt+K')
    await this.controllerWindow().getByRole('tab', { name }).click()
  }

  // The button's drag container and the controller window are MUI Poppers,
  // which carry role="tooltip" too, so a role lookup matches them as well.
  tooltipBubble(): Locator {
    return this.page.locator('.MuiTooltip-tooltip')
  }

  private get target(): Page | Frame {
    return this.videoFrame ?? this.page
  }

  // Locators pierce open shadow roots, so this also finds a <video> that a
  // web component keeps in its shadow tree.
  video(): Locator {
    const selector = 'video[data-testid="da-video"]'
    if (this.iframeSelector) {
      return this.page.frameLocator(this.iframeSelector).locator(selector)
    }
    return this.page.locator(selector)
  }

  // A bare <video> won't fire seek events on its own; synthesize them.
  async setVideoTime(seconds: number): Promise<void> {
    await this.forceVisible()
    const video = await this.videoHandle()
    await video.evaluate((v, t) => {
      v.currentTime = t
      v.dispatchEvent(new Event('seeking'))
      v.dispatchEvent(new Event('timeupdate'))
    }, seconds)
  }

  // .play() is a no-op on a src-less <video>; synthesize the events directly.
  async playVideo(): Promise<void> {
    await this.forceVisible()
    const video = await this.videoHandle()
    await video.evaluate((v) => {
      v.dispatchEvent(new Event('play'))
      v.dispatchEvent(new Event('playing'))
    })
  }

  // danmaku-engine gates emit on `documentVisible`; headless CI can flip it
  // false via a stray visibilitychange. Pin true before driving the video.
  private async forceVisible(): Promise<void> {
    await this.target.evaluate(() => {
      try {
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          get: () => 'visible',
        })
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          get: () => false,
        })
      } catch {
        // Getter already pinned by an earlier call.
      }
      document.dispatchEvent(new Event('visibilitychange'))
    })
  }

  // Pointer activity over the video is what wakes the in-player overlays. A
  // corner is used because the info panel may cover the video's center.
  async movePointerOverVideo(): Promise<void> {
    const box = await this.videoBox()
    if (!box) {
      throw new Error(
        'IntegrationPage.movePointerOverVideo: video not laid out'
      )
    }
    await this.page.mouse.move(box.x + box.width - 4, box.y + box.height - 4)
  }

  async movePointerOffVideo(): Promise<void> {
    await this.page.mouse.move(0, 0)
  }

  // Rendered danmaku nodes inside the player's (open) shadow root. For
  // iframe scenarios the renderer mounts in the iframe's document.
  commentElements(): Locator {
    if (this.iframeSelector) {
      return this.page
        .frameLocator(this.iframeSelector)
        .locator('#danmaku-anywhere-player .da-danmaku')
    }
    return this.page.locator('#danmaku-anywhere-player .da-danmaku')
  }

  // Hiding danmaku keeps the comment nodes and sets visibility: hidden on them.
  async commentVisibilities(): Promise<string[]> {
    return this.commentElements().evaluateAll((nodes) =>
      nodes.map((node) => getComputedStyle(node).visibility)
    )
  }

  // The danmu library's container element, where the occlusion mask-image is
  // applied. Lives in the iframe's document for iframe scenarios.
  danmuContainer(): Locator {
    const selector = '#danmaku-anywhere-player [data-danmu-container]'
    if (this.iframeSelector) {
      return this.page.frameLocator(this.iframeSelector).locator(selector)
    }
    return this.page.locator(selector)
  }

  private inPlayer(selector: string): Locator {
    const full = `#danmaku-anywhere-player ${selector}`
    if (this.iframeSelector) {
      return this.page.frameLocator(this.iframeSelector).locator(full)
    }
    return this.page.locator(full)
  }

  // The danmaku timeline at the bottom of the player, its density curve and
  // the offset chip above it.
  densityChart(): Locator {
    return this.inPlayer('.da-density-chart')
  }

  densityPlayhead(): Locator {
    return this.inPlayer('.da-density-playhead')
  }

  densityPlayheadLabel(): Locator {
    return this.inPlayer('.da-density-playhead-label')
  }

  densityCurve(): Locator {
    return this.inPlayer('.da-density-chart g path').first()
  }

  offsetChip(): Locator {
    return this.inPlayer('[data-testid="danmaku-offset-chip"]')
  }

  offsetChipMoveHandle(): Locator {
    return this.inPlayer('[data-testid="danmaku-offset-chip-move"]')
  }

  offsetChipOptions(): Locator {
    return this.inPlayer('[data-testid="danmaku-offset-chip-options"]')
  }

  offsetChipMenu(): Locator {
    return this.inPlayer('[data-testid="danmaku-offset-chip-menu"]')
  }

  offsetChipMenuItem(name: string | RegExp): Locator {
    return this.inPlayer(
      '[data-testid="danmaku-offset-chip-menu"] [role="menuitem"] > span:first-child'
    ).filter({ hasText: name })
  }

  offsetChipValue(): Locator {
    return this.inPlayer(
      '[data-testid="danmaku-offset-chip"] .da-offset-chip-value'
    )
  }

  alignmentStrip(): Locator {
    return this.inPlayer('[data-testid="danmaku-alignment-strip"]')
  }

  alignmentStripValue(): Locator {
    return this.inPlayer('[data-testid="danmaku-alignment-strip-value"]')
  }

  alignmentStripDone(): Locator {
    return this.inPlayer('[data-testid="danmaku-alignment-strip-done"]')
  }

  /**
   * A one-finger drag through CDP, since page.touchscreen only taps. The
   * finger comes to rest before it lifts: lifting while still moving counts
   * as a fling, and Chrome spends the next tap stopping it instead of
   * clicking.
   */
  async touchDrag(
    from: { x: number; y: number },
    to: { x: number; y: number },
    steps = 8
  ): Promise<void> {
    const cdp = await this.page.context().newCDPSession(this.page)
    const touch = (x: number, y: number) => [{ x, y, id: 1 }]
    let timestamp = Date.now() / 1000
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: touch(from.x, from.y),
      timestamp,
    })
    for (let i = 1; i <= steps; i++) {
      timestamp += FRAME_S
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: touch(
          from.x + ((to.x - from.x) * i) / steps,
          from.y + ((to.y - from.y) * i) / steps
        ),
        timestamp,
      })
    }
    if (steps > 0) {
      timestamp += REST_S
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: touch(to.x, to.y),
        timestamp,
      })
    }
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
      timestamp: timestamp + FRAME_S,
    })
    await cdp.detach()
  }

  async touchTap(locator: Locator): Promise<void> {
    const box = await locator.boundingBox()
    if (!box) {
      throw new Error('IntegrationPage.touchTap: target not laid out')
    }
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    await this.touchDrag(point, point, 0)
  }

  /**
   * Holds one finger on the target until its menu opens, then lifts it.
   * Desktop Chromium recognizes no long press, so the contextmenu event a phone
   * sends in the middle of one is dispatched by hand.
   */
  async touchLongPress(locator: Locator): Promise<void> {
    const box = await locator.boundingBox()
    if (!box) {
      throw new Error('IntegrationPage.touchLongPress: target not laid out')
    }
    const x = box.x + box.width / 2
    const y = box.y + box.height / 2
    const cdp = await this.page.context().newCDPSession(this.page)
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    })
    await locator.dispatchEvent('contextmenu', { clientX: x, clientY: y })
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
    })
    await cdp.detach()
  }

  // The in-video info panel and its parts, inside the player shadow root.
  infoPanel(): Locator {
    return this.inPlayer('.da-ip')
  }

  infoPanelHeadline(): Locator {
    return this.inPlayer('.da-ip-headline')
  }

  infoPanelCount(): Locator {
    return this.inPlayer('.da-ip-count-num')
  }

  // One status row per source; severity is carried on the row, not the panel.
  infoPanelRow(source: 'pipeline' | 'occlusion'): Locator {
    return this.inPlayer(`[data-da-ip-row][data-source="${source}"]`)
  }

  infoPanelRowWithSev(
    source: 'pipeline' | 'occlusion',
    sev: 'neutral' | 'info' | 'success' | 'danger'
  ): Locator {
    return this.inPlayer(
      `[data-da-ip-row][data-source="${source}"][data-sev="${sev}"]`
    )
  }

  infoPanelSourceChip(): Locator {
    return this.infoPanelRow('pipeline').locator('[data-da-ip-source]')
  }

  // The title shown in the collapsed glance (before hover).
  infoPanelGlanceTitle(): Locator {
    return this.infoPanelRow('pipeline').locator('.da-ip-glance-title')
  }

  infoPanelCollapseButton(): Locator {
    return this.inPlayer('.da-ip-collapse')
  }

  // The left-edge tab left behind once the panel is docked.
  infoPanelTab(): Locator {
    return this.inPlayer('.da-ip-tab')
  }
}
