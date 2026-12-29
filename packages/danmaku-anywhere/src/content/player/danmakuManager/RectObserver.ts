const areRectsEqual = (rect1: DOMRectReadOnly, rect2: DOMRectReadOnly) => {
  return (
    rect1.x === rect2.x &&
    rect1.y === rect2.y &&
    rect1.width === rect2.width &&
    rect1.height === rect2.height
  )
}

const getRect = (node: HTMLElement) => {
  const { top, left, width, height } = node.getBoundingClientRect()
  const { scrollX, scrollY } = node.ownerDocument.defaultView ?? window

  // since rect is relative to the viewport, we need to add the scroll position to get the absolute position
  return new DOMRectReadOnly(left + scrollX, top + scrollY, width, height)
}

// Players move or scale the video in ways no event reports: a CSS transform
// leaves the layout box alone, so ResizeObserver stays silent, and a player
// often applies it a while after the fullscreen switch.
const CHECK_INTERVAL_MS = 500

export class RectObserver {
  private readonly node: HTMLElement
  private currentRect: DOMRectReadOnly
  private interval: ReturnType<typeof setInterval>
  private rectChangeListeners: Set<(rect: DOMRectReadOnly) => void>
  private resizeObserver: ResizeObserver

  constructor(node: HTMLElement) {
    this.node = node
    this.currentRect = getRect(node)
    this.rectChangeListeners = new Set()
    this.resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.target === this.node) {
          this.check()
        }
      }
    })

    window.addEventListener('resize', this.check)
    window.addEventListener('scroll', this.check)
    document.addEventListener('fullscreenchange', this.check)

    this.resizeObserver.observe(node)
    this.interval = setInterval(this.check, CHECK_INTERVAL_MS)
  }

  get rect() {
    return this.currentRect
  }

  private check = () => {
    const rect = getRect(this.node)
    if (areRectsEqual(this.currentRect, rect)) {
      return
    }
    this.currentRect = rect
    this.rectChangeListeners.forEach((listener) => listener(rect))
  }

  public onRectChange(callback: (rect: DOMRectReadOnly) => void) {
    this.rectChangeListeners.add(callback)
    callback(this.currentRect)
  }

  public cleanup() {
    this.resizeObserver.disconnect()
    window.removeEventListener('resize', this.check)
    window.removeEventListener('scroll', this.check)
    document.removeEventListener('fullscreenchange', this.check)
    this.rectChangeListeners.clear()
    clearInterval(this.interval)
  }
}
