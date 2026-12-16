import data from './catalog.json'

export type Lang = 'zh' | 'en'

export type Localized = Record<Lang, string>

export type VideoId = 'lanterns' | 'dusk' | 'sea'

export interface Episode {
  title?: Localized
  video: VideoId
}

export interface Season {
  number: number
  episodes: Episode[]
}

export interface Show {
  id: string
  title: Localized
  parodyOf: Localized
  synopsis: Localized
  studio: Localized
  year: number
  airDay: number
  airTime: string
  colors: { sky: string; sun: string; ground: string }
  seasons: Season[]
}

export interface Catalog {
  featured: string
  shows: Show[]
}

export interface EpisodeRef {
  show: Show
  season: Season
  episode: Episode
  number: number
}

export const catalog = data as Catalog

export function findShow(id: string): Show | undefined {
  return catalog.shows.find((show) => show.id === id)
}

export function findEpisode(
  showId: string,
  seasonNumber: number,
  episodeNumber: number
): EpisodeRef | undefined {
  const show = findShow(showId)
  const season = show?.seasons.find(({ number }) => number === seasonNumber)
  const episode = season?.episodes[episodeNumber - 1]
  if (!show || !season || !episode) {
    return undefined
  }
  return { show, season, episode, number: episodeNumber }
}

export function firstEpisode(show: Show): EpisodeRef {
  const season = show.seasons[0]
  return { show, season, episode: season.episodes[0], number: 1 }
}

export function featuredEpisode(): EpisodeRef {
  const show = findShow(catalog.featured) ?? catalog.shows[0]
  return firstEpisode(show)
}

export function watchPath(ref: EpisodeRef): string {
  return `/watch/${ref.show.id}/${ref.season.number}/${ref.number}`
}

export function seriesPath(show: Show): string {
  return `/series/${show.id}`
}
