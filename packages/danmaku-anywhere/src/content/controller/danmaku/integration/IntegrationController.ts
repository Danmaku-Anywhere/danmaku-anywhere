import { normalizeTitle } from '@danmaku-anywhere/media-title'
import { inject, injectable } from 'inversify'
import { useToast } from '@/common/components/Toast/toastStore'
import { i18n } from '@/common/localization/i18n'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import type { IntegrationPolicy } from '@/common/options/integrationPolicyStore/schema'
import { isConfigPermissive } from '@/common/options/mountConfig/isPermissive'
import type { MountConfig } from '@/common/options/mountConfig/schema'
import { getTrackingService } from '@/common/telemetry/getTrackingService'
import { unmountQuietly } from '@/content/controller/common/danmakuCommands'
import {
  EpisodeMatcher,
  type EpisodeReporting,
} from '@/content/controller/danmaku/integration/EpisodeMatcher'
import {
  type EpisodeRun,
  EpisodeRuns,
} from '@/content/controller/danmaku/integration/episodeRuns'
import { EpisodeToast } from '@/content/controller/danmaku/integration/episodeToast'
import { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import type { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'
import { ObserverFactory } from '@/content/controller/danmaku/integration/observers/ObserverFactory'
import { createTitleParser } from '@/content/controller/danmaku/integration/parsing/createTitleParser'
import type {
  RawMedia,
  TitleParser,
} from '@/content/controller/danmaku/integration/parsing/TitleParser'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { onPreemptAutomatic } from '@/content/controller/store/automaticPreemption'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'

export interface IntegrationSettings {
  config: MountConfig
  policy: IntegrationPolicy | null
}

interface Session {
  config: MountConfig
  policy: IntegrationPolicy | null
  observer: MediaObserver
  parser: TitleParser
  parse?: AbortController
  // The media last handed to matching, so the same reading does not match
  // twice.
  shownMedia?: MediaInfo
}

function trace() {
  return useMatchingTrace.getState()
}

function integration() {
  return useStore.getState().integration
}

/**
 * Automatic matching for one controller: watches the page through an
 * observer, parses what it reads, and matches, loads and saves each episode.
 * Each resolve gives a new controller, which lives from `start` to `dispose`;
 * `configure` swaps the observer when the mount config or integration
 * changes, and `setVideo` follows the active frame's video.
 */
@injectable('Transient')
export class IntegrationController {
  private readonly runs = new EpisodeRuns()
  private readonly toast = new EpisodeToast()
  private readonly logger: ILogger
  private refresh: ((signal: AbortSignal) => void) | undefined
  private readonly reporting: EpisodeReporting = {
    toast: this.toast,
    refresh: (signal) => {
      this.refresh?.(signal)
    },
  }
  private stopFollowing: (() => void) | undefined
  private session: Session | undefined
  private videoKey: string | undefined

  constructor(
    @inject(EpisodeMatcher) private readonly matcher: EpisodeMatcher,
    @inject(LoggerSymbol) logger: ILogger
  ) {
    this.logger = logger.sub('[IntegrationController]')
  }

  /** `refresh` refetches the mounted episode from the result toast. */
  start(refresh: (signal: AbortSignal) => void) {
    this.refresh = refresh
    const unfollow = this.toast.follow(this.runs)
    const unpreempt = onPreemptAutomatic(() => {
      trace().cancelParsing()
      this.runs.end()
    })
    this.stopFollowing = () => {
      unfollow()
      unpreempt()
    }
  }

  /** Watches the page with these settings, or stops when given null. */
  configure(settings: IntegrationSettings | null) {
    if (this.session) {
      this.closeSession()
      if (settings === null) {
        integration().deactivate()
        integration().resetIntegration()
      }
    }
    if (settings === null) {
      return
    }
    const { config, policy } = settings
    if (isConfigPermissive(config) && config.mode === 'ai') {
      useToast
        .getState()
        .toast.warn(
          i18n.t(
            'integration.alert.aiDisabledTooPermissive',
            'AI is disabled because the mount config is too permissive'
          )
        )
      return
    }
    this.openSession(config, policy)
    this.applyVideo()
  }

  /** Follows the active frame's video; undefined when it has none. */
  setVideo(videoKey: string | undefined) {
    this.videoKey = videoKey
    this.applyVideo()
  }

  dispose() {
    this.closeSession()
    this.stopFollowing?.()
    this.stopFollowing = undefined
  }

  private openSession(config: MountConfig, policy: IntegrationPolicy | null) {
    const observer = ObserverFactory.create(config, policy)
    this.logger.debug('Created integration observer', observer.name)
    integration().activate()

    const session: Session = {
      config,
      policy,
      observer,
      parser: createTitleParser(config),
    }
    this.session = session

    observer.on({
      rawMediaChange: (raw: RawMedia) => {
        void this.parseRaw(session, raw)
      },
      mediaCleared: () => {
        session.parse?.abort()
        session.parse = undefined
        session.shownMedia = undefined
        this.runs.end()
      },
      error: (error: Error) => {
        this.reportError(error.message)
      },
    })
    observer.setup()
  }

  private closeSession() {
    const session = this.session
    if (!session) {
      return
    }
    this.session = undefined
    session.parse?.abort()
    this.runs.end()
    trace().stopObserving()
    session.observer.destroy()
  }

  private applyVideo() {
    const session = this.session
    if (!session) {
      return
    }
    // Whatever the integration was doing belonged to the previous video.
    this.runs.end()
    if (this.videoKey !== undefined) {
      trace().observe(session.config.mode === 'ai' ? 'ai' : 'xpath')
      session.observer.run()
      return
    }
    trace().stopObserving()
    session.observer.reset()
    integration().resetIntegration()
  }

  private reportError(message: string, parsingRun?: EpisodeRun) {
    getTrackingService().track('integrationPolicyError', {
      error: new Error(message),
    })
    if (parsingRun && !parsingRun.isCurrent()) {
      return
    }
    trace().recordObservationError(message)
    // The error does not invalidate work in flight: if the page recovers to
    // the same media, that run is still the right one.
    const run = this.runs.current() ?? this.runs.begin()
    this.toast.report(run, 'error', message)
    integration().setErrorMessage(message)
  }

  private async parseRaw(session: Session, raw: RawMedia) {
    session.parse?.abort()
    const controller = new AbortController()
    session.parse = controller
    const { parser } = session

    trace().recordObservation('capture', {
      status: 'ok',
      reason: raw.kind === 'fields' ? 'nodesFound' : 'pageRead',
    })
    trace().recordObservation('parse', {
      status: 'running',
      reason: 'parsing',
      detail: { parser: parser.kind },
    })
    let parsingRun: EpisodeRun | undefined
    if (parser.kind === 'ai') {
      parsingRun = this.runs.begin()
      this.toast.progress(
        parsingRun,
        i18n.t(
          'integration.alert.usingAI',
          'Using AI to parse show information'
        )
      )
    }

    const result = await parser.parse(raw, controller.signal)
    if (controller.signal.aborted) {
      return
    }
    session.parse = undefined

    if (!result.success) {
      // Forget the last media so the same media starts matching again once
      // the page recovers.
      session.shownMedia = undefined
      this.reportError(result.error, parsingRun)
      if (parsingRun?.isCurrent()) {
        this.runs.end()
      }
      return
    }
    // A parse the user overrode by picking or removing danmaku ended with its
    // run, and its result must not replace what they chose.
    if (parsingRun && !parsingRun.isCurrent()) {
      return
    }
    if (result.data === null || !normalizeTitle(result.data.title)) {
      trace().endParsing()
      if (parsingRun) {
        this.runs.end()
      }
      return
    }

    const media = MediaInfo.fromParsed(result.data)
    trace().recordObservation('parse', {
      status: 'ok',
      reason: 'parsed',
      detail: { media: media.toString(), parser: parser.kind },
    })
    if (session.shownMedia?.equals(media)) {
      if (parsingRun) {
        this.runs.end()
      }
      return
    }
    session.shownMedia = media
    this.startMatching(session, media)
  }

  private startMatching(session: Session, media: MediaInfo) {
    getTrackingService().track('integrationPolicyMediaChange', {
      mediaInfo: media.toJSON(),
      policy: session.policy,
    })
    const run = this.runs.begin()
    trace().beginRun(run.id)
    run.signal.addEventListener(
      'abort',
      () => {
        trace().cancelRun(run.id)
      },
      { once: true }
    )
    if (useStore.getState().danmaku.isMounted) {
      void unmountQuietly()
    }

    // Another episode of the same show keeps whatever the user searched.
    if (integration().mediaInfo?.getKey() !== media.getKey()) {
      usePopup.getState().setSearchTitle(media.title)
    }
    integration().setMediaInfo(media)
    integration().setErrorMessage()

    void this.matcher.match(run, media, this.reporting)
  }
}
