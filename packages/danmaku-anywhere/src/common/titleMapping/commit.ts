import type { MediaIdentity } from '@danmaku-anywhere/media-title'
import type { LinkSource, Sighting } from './TitleMapping'

export interface ProposedLink {
  providerConfigId: string
  seasonId: number
  via: LinkSource
}

export type SeenAs = Omit<Sighting, 'firstSeen' | 'lastSeen' | 'count'>

export interface MappingCommit {
  identity: MediaIdentity
  displayTitle: string
  year?: number
  link?: ProposedLink
  sighting: SeenAs
  // The row's updatedAt when the match read it, null when there was no row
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
