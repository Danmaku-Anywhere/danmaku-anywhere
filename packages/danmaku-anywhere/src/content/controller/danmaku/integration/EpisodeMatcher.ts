import type { Season } from '@danmaku-anywhere/danmaku-model'
import { isCustomEpisode } from '@/common/danmaku/utils'
import { i18n } from '@/common/localization/i18n'
import type { ProviderConfig } from '@/common/options/providerConfig/schema'
import { describeOutcome } from '@/content/controller/common/describeOutcome'
import { sourceConfigs } from '@/content/controller/common/sourceConfigs'
import type { EpisodeRun } from '@/content/controller/danmaku/integration/episodeRuns'
import type { EpisodeToast } from '@/content/controller/danmaku/integration/episodeToast'
import {
  findEpisodeDanmaku,
  type FindOutcome,
} from '@/content/controller/danmaku/integration/findEpisodeDanmaku'
import type { MediaInfo } from '@/content/controller/danmaku/integration/models/MediaInfo'
import { usePopup } from '@/content/controller/store/popupStore'

function pageSeasonOf(media: MediaInfo): number | undefined {
  if (media.season?.kind !== 'number') {
    return undefined
  }
  return media.season.n
}

// Only a failure can name a source, so the configs are read only then.
async function sourcesFor(outcome: FindOutcome): Promise<ProviderConfig[]> {
  if (outcome.status !== 'fetchFailed' && outcome.status !== 'matchFailed') {
    return []
  }
  return sourceConfigs()
}

/**
 * Finds the danmaku for one run's episode, reports the outcome in the episode
 * toast, and offers the seasons to pick from when the match is ambiguous.
 */
export class EpisodeMatcher {
  constructor(
    private readonly toast: EpisodeToast,
    private readonly refresh: (signal: AbortSignal) => void
  ) {}

  async match(run: EpisodeRun, media: MediaInfo) {
    const outcome = await this.work(run, media)
    if (outcome.status === 'ambiguous' && run.isCurrent()) {
      this.offerSeasons(run, media, outcome.seasons)
    }
  }

  private async work(run: EpisodeRun, media: MediaInfo, season?: Season) {
    this.toast.progress(
      run,
      i18n.t('integration.alert.finding', 'Finding danmaku for {{name}}…', {
        name: media.toString(),
      })
    )
    const outcome = await findEpisodeDanmaku(run, media, season)
    await this.report(run, media, outcome)
    return outcome
  }

  private async report(
    run: EpisodeRun,
    media: MediaInfo,
    outcome: FindOutcome
  ) {
    if (outcome.status === 'ambiguous') {
      this.toast.dismiss(run)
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
          this.refresh(run.signal)
        },
      },
      await sourcesFor(outcome)
    )
    if (!described) {
      this.toast.dismiss(run)
      return
    }
    this.toast.report(
      run,
      described.severity,
      described.message,
      described.action
    )
  }

  private offerSeasons(run: EpisodeRun, media: MediaInfo, seasons: Season[]) {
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
          const outcome = await this.work(run, media, season)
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
