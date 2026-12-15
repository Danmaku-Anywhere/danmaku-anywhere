import type { DanmakuRenderer } from '@danmaku-anywhere/danmaku-engine'
import { inject, injectable } from 'inversify'
import { DanmakuLayoutService } from '../danmakuLayout/DanmakuLayoutService'

const STATS_INTERVAL_MS = 500

@injectable('Singleton')
export class DanmakuDebugOverlayService {
  private isDebugEnabled = false
  private isMounted = false
  private statsNode?: HTMLElement
  private renderer?: DanmakuRenderer
  private statsTimer?: ReturnType<typeof setInterval>

  constructor(
    @inject(DanmakuLayoutService)
    private layoutManager: DanmakuLayoutService
  ) {}

  public attach(renderer: DanmakuRenderer) {
    this.renderer = renderer
  }

  setDebugEnabled(enabled: boolean) {
    this.isDebugEnabled = enabled

    if (enabled) {
      this.addDebugHighlight()
      this.mount()
    } else {
      this.removeDebugHighlight()
      this.unmount()
    }
  }

  private addDebugHighlight() {
    this.layoutManager.wrapper.style.border = '1px solid red'
  }

  private removeDebugHighlight() {
    this.layoutManager.wrapper.style.border = 'none'
  }

  mount() {
    if (this.isMounted) {
      this.unmount()
    }

    const renderer = this.renderer
    if (!renderer || !this.isDebugEnabled) {
      return
    }

    const stats = document.createElement('div')
    stats.style.position = 'absolute'
    stats.style.top = '0'
    stats.style.left = '0'
    stats.style.background = 'rgba(0, 0, 0, 0.5)'
    stats.style.color = 'white'
    stats.style.fontFamily = 'monospace'
    stats.style.padding = '8px 16px'
    stats.id = 'danmaku-anywhere-manager-stats'

    this.statsNode = stats

    this.layoutManager.wrapper.appendChild(stats)

    const update = () => {
      const { total, dropped, onScreen } = renderer.stats()
      stats.innerHTML = `
      <div>All: ${total}</div>
      <div>Dropped: ${dropped}</div>
      <div>View: ${onScreen}</div>
    `
    }

    update()
    this.statsTimer = setInterval(update, STATS_INTERVAL_MS)
    this.isMounted = true
  }

  unmount() {
    clearInterval(this.statsTimer)
    this.statsTimer = undefined

    if (this.statsNode) {
      this.statsNode.remove()
      this.statsNode = undefined
    }

    this.isMounted = false
  }
}
