import data from './catalog.json'

export type Lang = 'zh' | 'en'

export type Localized = Record<Lang, string>

export type VideoId = 'lanterns' | 'dusk' | 'sea'

export const posterScenes = [
  'hills',
  'rays',
  'city',
  'rings',
  'peaks',
  'beam',
  'waves',
  'porthole',
] as const

export type PosterScene = (typeof posterScenes)[number]

export interface Episode {
  title: Localized
  synopsis: Localized
  /** A list is one episode the site plays as several videos in a row. */
  video: VideoId | VideoId[]
}

export interface Season {
  number: number
  episodes: Episode[]
}

export interface Show {
  id: string
  title: Localized
  synopsis: Localized
  year: number
  airDay: number
  airTime: string
  colors: { sky: string; sun: string; ground: string }
  poster: PosterScene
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

export const CLIP_SECONDS = 120

export function episodeVideos({ video }: Episode): VideoId[] {
  return Array.isArray(video) ? video : [video]
}

export function episodeSeconds(episode: Episode): number {
  return episodeVideos(episode).length * CLIP_SECONDS
}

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

export function nextEpisode(ref: EpisodeRef): EpisodeRef | undefined {
  const { show, season, number } = ref
  const episode = season.episodes[number]
  if (episode) {
    return { show, season, episode, number: number + 1 }
  }
  const nextSeason = show.seasons.find(
    (item) => item.number === season.number + 1
  )
  if (nextSeason) {
    return {
      show,
      season: nextSeason,
      episode: nextSeason.episodes[0],
      number: 1,
    }
  }
  return undefined
}

export function episodeTotal(show: Show): number {
  let total = 0
  for (const season of show.seasons) {
    total += season.episodes.length
  }
  return total
}

export function featuredEpisode(): EpisodeRef {
  const show = findShow(catalog.featured) ?? catalog.shows[0]
  return firstEpisode(show)
}

export function watchPath(ref: EpisodeRef, part = 1): string {
  const path = `/watch/${ref.show.id}/${ref.season.number}/${ref.number}`
  return part === 1 ? path : `${path}/${part}`
}

export function seriesPath(show: Show): string {
  return `/series/${show.id}`
}
