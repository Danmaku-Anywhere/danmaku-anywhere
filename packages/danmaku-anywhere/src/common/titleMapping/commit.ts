import type { MediaIdentity } from '@danmaku-anywhere/media-title'
import type { LinkSource, Sighting } from './TitleMapping'

export interface ProposedLink {
  providerConfigId: string
  seasonId: number
  via: LinkSource
}

/**
 * What the content side saves once the matched episode is showing: a link to
 * write, or only the sighting of a row the match used. `expectedVersion` is the
 * row's updatedAt when the match read it, null when there was no row.
 */
export type MappingSave =
  | { kind: 'link'; link: ProposedLink; expectedVersion: number | null }
  | { kind: 'sighting'; expectedVersion: number }

export type SeenAs = Omit<Sighting, 'firstSeen' | 'lastSeen' | 'count'>

export interface MappingCommit {
  identity: MediaIdentity
  displayTitle: string
  year?: number
  link?: ProposedLink
  sighting: SeenAs
  expectedVersion: number | null
}

export type CommitResult =
  | { status: 'committed' }
  | { status: 'sightingRecorded' }
  | { status: 'unchanged' }
  | { status: 'kept'; reason: 'manual' | 'stale' }

export interface ManualLink {
  identity: MediaIdentity
  displayTitle: string
  year?: number
  providerConfigId: string
  seasonId: number
}
