import { normalizeTitle } from '@danmaku-anywhere/media-title'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useToast } from '@/common/components/Toast/toastStore'
import { Logger } from '@/common/Logger'
import { isConfigPermissive } from '@/common/options/mountConfig/isPermissive'
import { getTrackingService } from '@/common/telemetry/getTrackingService'
import { useActiveConfig } from '@/content/controller/common/context/useActiveConfig'
import { useActiveIntegration } from '@/content/controller/common/context/useActiveIntegration'
import { unmountQuietly } from '@/content/controller/common/danmakuCommands'
import {
  type EpisodeRun,
  EpisodeRuns,
} from '@/content/controller/danmaku/integration/episodeRuns'
import { EpisodeToast } from '@/content/controller/danmaku/integration/episodeToast'
import { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import type { MediaObserver } from '@/content/controller/danmaku/integration/observers/MediaObserver'
import { ObserverFactory } from '@/content/controller/danmaku/integration/observers/ObserverFactory'
import { createTitleParser } from '@/content/controller/danmaku/integration/parsing/createTitleParser'
import type { RawMedia } from '@/content/controller/danmaku/integration/parsing/TitleParser'
import { useMatchingTrace } from '@/content/controller/danmaku/integration/trace/useMatchingTrace'
import { onPreemptAutomatic } from '@/content/controller/store/automaticPreemption'
import { usePopup } from '@/content/controller/store/popupStore'
import { useStore } from '@/content/controller/store/store'
import { useEpisodeMatching } from './useEpisodeMatching'
import { useSyncIntegrationManualMode } from './useSyncIntegrationManualMode'
import { useWarnIncompleteConfig } from './useWarnIncompleteConfig'

export const useIntegrationPolicy = () => {
  const { t } = useTranslation()

  const { toast } = useToast()

  const [observer, setObserver] = useState<MediaObserver | null>(null)

  const activeFrameVideoKey = useStore((s) => {
    const af = s.frame.activeFrame
    if (!af?.hasVideo) {
      return undefined
    }
    return `${af.frameId}:${af.videoChangeCount}`
  })
  const {
    setMediaInfo,
    setErrorMessage,
    activate,
    deactivate,
    resetIntegration,
  } = useStore.use.integration()

  const trace = useMatchingTrace.getState()
  const [runs] = useState(() => new EpisodeRuns())
  const [episodeToast] = useState(() => new EpisodeToast())
  const matchEpisode = useEpisodeMatching(episodeToast)

  const integrationPolicy = useActiveIntegration()
  const activeConfig = useActiveConfig()

  const isManual = useSyncIntegrationManualMode()
  const isConfigIncomplete = useWarnIncompleteConfig()

  useEffect(() => {
    const unfollow = episodeToast.follow(runs)
    const unpreempt = onPreemptAutomatic(() => {
      useMatchingTrace.getState().cancelParsing()
      runs.end()
    })
    return () => {
      unfollow()
      unpreempt()
    }
  }, [runs, episodeToast])

  useEffect(() => {
    if (isManual || isConfigIncomplete) {
      if (observer) {
        Logger.debug(
          'Destroying integration observer because manual mode or config is incomplete'
        )
        observer.destroy()
        trace.stopObserving()
        setObserver(null)
        deactivate()
        resetIntegration()
      }
      return
    }

    if (isConfigPermissive(activeConfig) && activeConfig.mode === 'ai') {
      toast.warn(
        t(
          'integration.alert.aiDisabledTooPermissive',
          'AI is disabled because the mount config is too permissive'
        )
      )
      return
    }

    const newObserver = ObserverFactory.create(
      activeConfig,
      integrationPolicy?.policy ?? null
    )
    Logger.debug('Created integration observer', newObserver.name)

    activate()

    const parser = createTitleParser(activeConfig)
    let parse: AbortController | undefined
    let shownMedia: MediaInfo | undefined

    const reportError = (message: string, parsingRun?: EpisodeRun) => {
      getTrackingService().track('integrationPolicyError', {
        error: new Error(message),
      })
      if (parsingRun && !parsingRun.isCurrent()) {
        return
      }
      trace.recordObservationError(message)
      // The error does not invalidate work in flight: if the page recovers
      // to the same media, that run is still the right one.
      const run = runs.current() ?? runs.begin()
      episodeToast.report(run, 'error', message)
      setErrorMessage(message)
    }

    const startMatching = (state: MediaInfo) => {
      getTrackingService().track('integrationPolicyMediaChange', {
        mediaInfo: state.toJSON(),
        policy: integrationPolicy,
      })
      const run = runs.begin()
      trace.beginRun(run.id)
      run.signal.addEventListener(
        'abort',
        () => {
          trace.cancelRun(run.id)
        },
        { once: true }
      )
      if (useStore.getState().danmaku.isMounted) {
        void unmountQuietly()
      }

      // Another episode of the same show keeps whatever the user searched.
      if (
        useStore.getState().integration.mediaInfo?.getKey() !== state.getKey()
      ) {
        usePopup.getState().setSearchTitle(state.title)
      }
      setMediaInfo(state)
      setErrorMessage()

      void matchEpisode(run, state)
    }

    const parseRaw = async (raw: RawMedia) => {
      parse?.abort()
      const controller = new AbortController()
      parse = controller

      trace.recordObservation('capture', {
        status: 'ok',
        reason: raw.kind === 'fields' ? 'nodesFound' : 'pageRead',
      })
      trace.recordObservation('parse', {
        status: 'running',
        reason: 'parsing',
        detail: { parser: parser.kind },
      })
      let parsingRun: EpisodeRun | undefined
      if (parser.kind === 'ai') {
        parsingRun = runs.begin()
        episodeToast.progress(
          parsingRun,
          t('integration.alert.usingAI', 'Using AI to parse show information')
        )
      }

      const result = await parser.parse(raw, controller.signal)
      if (controller.signal.aborted) {
        return
      }
      parse = undefined

      if (!result.success) {
        // Forget the last media so the same media starts matching again
        // once the page recovers.
        shownMedia = undefined
        reportError(result.error, parsingRun)
        if (parsingRun?.isCurrent()) {
          runs.end()
        }
        return
      }
      // A parse the user overrode by picking or removing danmaku ended with
      // its run, and its result must not replace what they chose.
      if (parsingRun && !parsingRun.isCurrent()) {
        return
      }
      if (result.data === null || !normalizeTitle(result.data.title)) {
        trace.endParsing()
        if (parsingRun) {
          runs.end()
        }
        return
      }

      const state = MediaInfo.fromParsed(result.data)
      trace.recordObservation('parse', {
        status: 'ok',
        reason: 'parsed',
        detail: { media: state.toString(), parser: parser.kind },
      })
      if (shownMedia?.equals(state)) {
        if (parsingRun) {
          runs.end()
        }
        return
      }
      shownMedia = state
      startMatching(state)
    }

    newObserver.on({
      rawMediaChange: (raw: RawMedia) => {
        void parseRaw(raw)
      },
      mediaCleared: () => {
        parse?.abort()
        parse = undefined
        shownMedia = undefined
        runs.end()
      },
      error: (error: Error) => {
        reportError(error.message)
      },
    })

    newObserver.setup()
    setObserver(newObserver)

    return () => {
      parse?.abort()
      runs.end()
      trace.stopObserving()
      newObserver.destroy()
      setObserver(null)
    }
  }, [activeConfig, integrationPolicy, isManual, isConfigIncomplete])

  useEffect(() => {
    if (!observer) {
      return
    }
    // Whatever the integration was doing belonged to the previous video.
    runs.end()
    if (activeFrameVideoKey !== undefined) {
      trace.observe(activeConfig.mode === 'ai' ? 'ai' : 'xpath')
      observer.run()
    } else {
      trace.stopObserving()
      observer.reset()
      resetIntegration()
    }
  }, [activeFrameVideoKey, observer])
}
