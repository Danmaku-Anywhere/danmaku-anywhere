import type { Season } from '@danmaku-anywhere/danmaku-model'
import { inject, injectable } from 'inversify'
import { isCustomEpisode } from '@/common/danmaku/utils'
import { i18n } from '@/common/localization/i18n'
import { withLocalizedBuiltinNames } from '@/common/options/providerConfig/builtinNames'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { ProviderConfigService } from '@/common/options/providerConfig/service'
import { describeOutcome } from '@/content/controller/common/describeOutcome'
import {
  EpisodePipeline,
  type FindOutcome,
} from '@/content/controller/danmaku/integration/EpisodePipeline'
import type { EpisodeRun } from '@/content/controller/danmaku/integration/episodeRuns'
import type { EpisodeToast } from '@/content/controller/danmaku/integration/episodeToast'
import type { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { usePopup } from '@/content/controller/store/popupStore'

function pageSeasonOf(media: MediaInfo): number | undefined {
  if (media.season?.kind !== 'number') {
    return undefined
  }
  return media.season.n
}

/** What a controller lends the matcher for the toast it shows. */
export interface EpisodeReporting {
  toast: EpisodeToast
  refresh: (signal: AbortSignal) => void
}

/**
 * Finds the danmaku for one run's episode, reports the outcome in the episode
 * toast, and offers the seasons to pick from when the match is ambiguous.
 */
@injectable('Singleton')
export class EpisodeMatcher {
  constructor(
    @inject(EpisodePipeline) private readonly pipeline: EpisodePipeline,
    @inject(ProviderConfigService)
    private readonly providerConfigs: ProviderConfigService
  ) {}

  async match(run: EpisodeRun, media: MediaInfo, reporting: EpisodeReporting) {
    const outcome = await this.work(run, media, reporting)
    if (outcome.status === 'ambiguous' && run.isCurrent()) {
      this.offerSeasons(run, media, outcome.seasons, reporting)
    }
  }

  // Only a failure can name a source, so the configs are read only then.
  private async sourcesFor(outcome: FindOutcome): Promise<ProviderConfig[]> {
    if (outcome.status !== 'fetchFailed' && outcome.status !== 'matchFailed') {
      return []
    }
    const configs = await this.providerConfigs.getAll()
    return withLocalizedBuiltinNames(configs, i18n.language)
  }

  private async work(
    run: EpisodeRun,
    media: MediaInfo,
    reporting: EpisodeReporting,
    season?: Season
  ) {
    reporting.toast.progress(
      run,
      i18n.t('integration.alert.finding', 'Finding danmaku for {{name}}…', {
        name: media.toString(),
      })
    )
    const outcome = await this.pipeline.find(run, media, season)
    await this.report(run, media, outcome, reporting)
    return outcome
  }

  private async report(
    run: EpisodeRun,
    media: MediaInfo,
    outcome: FindOutcome,
    { toast, refresh }: EpisodeReporting
  ) {
    if (outcome.status === 'ambiguous') {
      toast.dismiss(run)
      return
    }
    // A local file's title often names only the show.
    const localName =
      outcome.status === 'mounted' && isCustomEpisode(outcome.episode)
        ? media.toString()
        : undefined
    const described = describeOutcome(
      outcome,
      {
        name: localName,
        onRefresh: () => {
          refresh(run.signal)
        },
      },
      await this.sourcesFor(outcome)
    )
    if (!described) {
      toast.dismiss(run)
      return
    }
    toast.report(run, described.severity, described.message, described.action)
  }

  private offerSeasons(
    run: EpisodeRun,
    media: MediaInfo,
    seasons: Season[],
    reporting: EpisodeReporting
  ) {
    let applying = false
    const selection = usePopup.getState().offerSelection({
      label: media.toString(),
      seasons,
      pageSeason: pageSeasonOf(media),
      pageEpisode: media.episode,
      apply: async (season) => {
        if (applying || !run.isCurrent()) {
          return
        }
        applying = true
        try {
          const outcome = await this.work(run, media, reporting, season)
          if (outcome.status === 'mounted' || outcome.status === 'unchanged') {
            usePopup.getState().closeSelection(selection)
          }
        } finally {
          applying = false
        }
      },
    })
    run.signal.addEventListener(
      'abort',
      () => {
        usePopup.getState().withdrawSelection(selection)
      },
      { once: true }
    )
  }
}
