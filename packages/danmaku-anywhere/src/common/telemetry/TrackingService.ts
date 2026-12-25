import { clarity, type Core } from 'clarity-js'

export interface TrackingService {
  identify(userId: string): void
  track(name: string, attributes?: object): void
  tag(key: string, value: string): void
  init(): void
  stop(): void
}

export class NoopTrackingService implements TrackingService {
  identify(userId: string): void {
    // noop
  }

  track(name: string, attributes?: object): void {
    // noop
  }

  tag(key: string, value: string): void {
    // noop
  }

  init(): void {
    // noop
  }

  stop(): void {
    // noop
  }
}

export class CombinedTrackingService implements TrackingService {
  constructor(private clarityOptions: Core.Config) {}

  identify(userId: string) {
    clarity.identify(userId)
  }

  track(name: string, attributes?: object) {
    // Attributes can carry the title or address of the page.
    if (!this.clarityOptions.content) {
      clarity.event(name, '')
      return
    }
    try {
      clarity.event(name, JSON.stringify(attributes))
    } catch {
      // ignore
    }
  }

  tag(key: string, value: string) {
    clarity.set(key, value)
  }

  init() {
    this.startWith(this.clarityOptions)
  }

  // Clarity stops by itself after a navigation or five idle minutes and keeps
  // a timer or listeners that start it again with its last options. Its stop()
  // does nothing in that state, so start it once with an upload that goes
  // nowhere: that removes the listeners and silences a restart by the timer.
  stop() {
    this.startWith({ ...this.clarityOptions, upload: () => undefined })
    clarity.stop()
  }

  private startWith(options: Core.Config) {
    clarity.stop()
    clarity.start(options)
  }
}
