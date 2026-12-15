import {
  identityKey,
  type MediaIdentity,
  parseSeasonField,
  type Season,
  toIdentity,
} from '@danmaku-anywhere/media-title'
import { i18n } from '@/common/localization/i18n'
import type { SightingRaw } from '@/common/titleMapping/TitleMapping'
import type {
  ParsedMedia,
  ParserKind,
} from '@/content/controller/danmaku/integration/parsing/TitleParser'

function seasonFromDecorator(decorator: string | undefined) {
  if (decorator === undefined) {
    return undefined
  }
  return parseSeasonField(decorator) ?? undefined
}

export interface MediaInfoDto {
  /**
   * The name of the season
   */
  title: string
  /**
   * The numeric episode within the season (1-indexed), when the page names one
   */
  episode?: number
  /**
   * Any text that decorates the season, for example, S2, 2nd Season, etc.
   */
  seasonDecorator?: string
  /**
   * The season the decorator names; read from the decorator when not given
   */
  season?: Season
  year?: number
  /**
   * The title of the episode
   */
  episodeTitle?: string
  /**
   * The original title of the media as it was extracted from the page
   */
  originalTitle?: string
  source?: ParserKind
  raw?: SightingRaw
}

export class MediaInfo {
  public readonly title: string
  public readonly episode?: number
  public readonly seasonDecorator?: string
  public readonly season?: Season
  public readonly year?: number
  public readonly episodeTitle?: string
  public readonly originalTitle?: string
  public readonly source?: ParserKind
  public readonly raw?: SightingRaw
  public readonly identity: MediaIdentity

  static fromParsed(parsed: ParsedMedia) {
    return new MediaInfo({
      title: parsed.title,
      episode: parsed.episode,
      seasonDecorator: parsed.seasonText,
      season: parsed.season,
      year: parsed.year,
      episodeTitle: parsed.episodeTitle,
      originalTitle: parsed.originalTitle,
      source: parsed.source,
      raw: parsed.raw,
    })
  }

  constructor(data: MediaInfoDto) {
    this.title = data.title
    this.episode = data.episode
    this.seasonDecorator = data.seasonDecorator
    this.season = data.season ?? seasonFromDecorator(data.seasonDecorator)
    this.year = data.year
    this.episodeTitle = data.episodeTitle
    this.originalTitle = data.originalTitle
    this.source = data.source
    this.raw = data.raw
    this.identity = toIdentity({ title: data.title, season: this.season })
  }

  private formatSeason() {
    if (this.season?.kind === 'number') {
      return i18n.t('anime.numericSeason', 'Season {{season}}', {
        season: this.season.n,
      })
    }
    return this.seasonDecorator
  }

  label() {
    const season = this.formatSeason()
    if (season === undefined) {
      return this.title
    }
    return `${this.title} ${season}`
  }

  getKey() {
    return identityKey(this.identity)
  }

  toString() {
    if (this.episode === undefined) {
      return this.label()
    }
    const episode = i18n.t('anime.numericEpisode', 'Episode {{episode}}', {
      episode: this.episode,
    })
    return `${this.label()} ${episode}`
  }

  equals(other: MediaInfo) {
    return (
      this.getKey() === other.getKey() &&
      this.episode === other.episode &&
      this.year === other.year
    )
  }

  toJSON(): MediaInfoDto {
    return {
      title: this.title,
      episode: this.episode,
      seasonDecorator: this.seasonDecorator,
      episodeTitle: this.episodeTitle,
      originalTitle: this.originalTitle,
    }
  }
}
