import type { MediaIdentity } from '@danmaku-anywhere/media-title'
import { identityKey } from '@danmaku-anywhere/media-title'

export type MappingOrigin = 'auto' | 'manual'

export type LinkSource = 'auto-search' | 'picked' | 'manual' | 'season-id'

export interface ProviderLink {
  seasonId: number
  via: LinkSource
  at: number
}

export interface SightingRaw {
  title: string
  season?: string
  episode?: string
}

export interface Sighting {
  // Hostname only, never a path or query
  host: string
  raw: SightingRaw
  parsedBy: 'rules' | 'ai'
  parserVersion: number
  firstSeen: number
  lastSeen: number
  count: number
}

export type TitleMappingRow = {
  id: string
  identity: MediaIdentity
  displayTitle: string
  // A different known year on the page blocks reuse of this row
  year?: number
  origin: MappingOrigin
  seasons: Record<string, number>
  // Derived from seasons for the multi-entry index
  seasonIds: number[]
  // Folder path of a naming rule
  local?: string
  providerHistory: Record<string, ProviderLink>
  sightings: Sighting[]
  createdAt: number
  updatedAt: number
}

export const MAX_SIGHTINGS = 20
const SIGHTING_REFRESH_MS = 24 * 60 * 60 * 1000
const MAX_RAW_LENGTH = 200

// The episode changes on every page of a show, so it is not part of what
// makes a sighting new.
function sameSighting(
  a: Sighting,
  b: Omit<Sighting, 'firstSeen' | 'lastSeen' | 'count'>
) {
  return (
    a.host === b.host &&
    a.raw.title === b.raw.title &&
    a.raw.season === b.raw.season
  )
}

function clip(text: string | undefined) {
  return text === undefined ? undefined : text.slice(0, MAX_RAW_LENGTH)
}

/**
 * Adds a sighting, or bumps the matching one when its last sighting is more
 * than a day old. Returns null when nothing needs to be written.
 */
export function withSighting(
  sightings: Sighting[],
  seen: Omit<Sighting, 'firstSeen' | 'lastSeen' | 'count'>,
  now: number
): Sighting[] | null {
  const clipped = {
    ...seen,
    raw: {
      title: seen.raw.title.slice(0, MAX_RAW_LENGTH),
      season: clip(seen.raw.season),
      episode: clip(seen.raw.episode),
    },
  }
  const existing = sightings.find((sighting) => sameSighting(sighting, clipped))
  if (existing) {
    if (now - existing.lastSeen <= SIGHTING_REFRESH_MS) {
      return null
    }
    return sightings.map((sighting) =>
      sighting === existing
        ? { ...sighting, lastSeen: now, count: sighting.count + 1 }
        : sighting
    )
  }
  const added = [
    ...sightings,
    { ...clipped, firstSeen: now, lastSeen: now, count: 1 },
  ]
  if (added.length <= MAX_SIGHTINGS) {
    return added
  }
  const oldest = added.reduce((a, b) => (b.lastSeen < a.lastSeen ? b : a))
  return added.filter((sighting) => sighting !== oldest)
}

export class TitleMapping {
  private constructor(private readonly row: TitleMappingRow) {}

  static create(input: {
    identity: MediaIdentity
    displayTitle: string
    year?: number
    origin: MappingOrigin
    now: number
  }) {
    return new TitleMapping({
      id: identityKey(input.identity),
      identity: input.identity,
      displayTitle: input.displayTitle,
      year: input.year,
      origin: input.origin,
      seasons: {},
      seasonIds: [],
      providerHistory: {},
      sightings: [],
      createdAt: input.now,
      updatedAt: input.now,
    })
  }

  static fromRow(row: TitleMappingRow): TitleMapping {
    return new TitleMapping(row)
  }

  static reviveAll(rows: TitleMappingRow[]) {
    return rows.map((row) => TitleMapping.fromRow(row))
  }

  static hasMapping(
    mappings: TitleMapping[],
    id: string,
    providerConfigId: string,
    seasonId: number
  ) {
    const mapping = mappings.find((item) => item.id === id)
    return mapping?.getSeasonId(providerConfigId) === seasonId
  }

  toRow(): TitleMappingRow {
    return this.row
  }

  get id() {
    return this.row.id
  }

  get identity() {
    return this.row.identity
  }

  get displayTitle() {
    return this.row.displayTitle
  }

  get year() {
    return this.row.year
  }

  get origin() {
    return this.row.origin
  }

  get seasonIds() {
    return this.row.seasonIds
  }

  get local() {
    return this.row.local
  }

  get sightings() {
    return this.row.sightings
  }

  get updatedAt() {
    return this.row.updatedAt
  }

  getSeasonId(providerConfigId: string): number | undefined {
    return this.row.seasons[providerConfigId]
  }

  isLinkedByHand(providerConfigId: string): boolean {
    const link = this.row.providerHistory[providerConfigId]
    return link !== undefined && link.via === 'manual'
  }

  // updatedAt is the version a commit compares against, so every change must
  // move it forward, even two changes within the same millisecond.
  private with(changes: Partial<TitleMappingRow>, now: number): TitleMapping {
    const seasons = changes.seasons ?? this.row.seasons
    return new TitleMapping({
      ...this.row,
      ...changes,
      seasons,
      seasonIds: Array.from(new Set(Object.values(seasons))),
      updatedAt: Math.max(now, this.row.updatedAt + 1),
    })
  }

  withLink(
    providerConfigId: string,
    seasonId: number,
    via: LinkSource,
    now: number
  ): TitleMapping {
    return this.with(
      {
        seasons: { ...this.row.seasons, [providerConfigId]: seasonId },
        providerHistory: {
          ...this.row.providerHistory,
          [providerConfigId]: { seasonId, via, at: now },
        },
      },
      now
    )
  }

  withoutProvider(providerConfigId: string, now: number): TitleMapping {
    const seasons = { ...this.row.seasons }
    delete seasons[providerConfigId]
    const providerHistory = { ...this.row.providerHistory }
    delete providerHistory[providerConfigId]
    return this.with({ seasons, providerHistory }, now)
  }

  withoutSeasonId(seasonId: number, now: number): TitleMapping {
    const seasons = Object.fromEntries(
      Object.entries(this.row.seasons).filter(([, id]) => id !== seasonId)
    )
    return this.with({ seasons }, now)
  }

  withLocal(folderPath: string | undefined, now: number): TitleMapping {
    return this.with({ local: folderPath }, now)
  }

  // The version a commit checks is updatedAt, and a sighting is not a change
  // to the mapping, so it leaves updatedAt alone.
  withSightings(sightings: Sighting[]): TitleMapping {
    return new TitleMapping({ ...this.row, sightings })
  }
}
