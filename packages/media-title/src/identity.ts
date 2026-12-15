import type { Installment } from './installment.js'
import { normalizeTitle } from './normalizeTitle.js'
import type { Season } from './season.js'

export interface MediaIdentity {
  title: string
  // Null when the page named no season, which is not the same as season 1
  season: Season | null
  part: number | null
  installment: Installment | null
}

const IDENTITY_VERSION = 1

export function toIdentity(parsed: {
  title: string
  season?: Season
  part?: number
  installment?: Installment
}): MediaIdentity {
  let season: Season | null = parsed.season ?? null
  if (season?.kind === 'named') {
    season = { kind: 'named', label: normalizeTitle(season.label) }
  }
  return {
    title: normalizeTitle(parsed.title),
    season,
    part: parsed.part ?? null,
    installment: parsed.installment ?? null,
  }
}

function seasonTuple(season: Season | null) {
  if (season === null) {
    return null
  }
  if (season.kind === 'number') {
    return ['n', season.n]
  }
  return ['l', season.label]
}

/**
 * The stored key for an identity. Numbered and named seasons are tagged so
 * season 2 and a season named "2" never collide, and the leading version lets
 * a later format tell its keys apart from these.
 */
export function identityKey(identity: MediaIdentity): string {
  return JSON.stringify([
    IDENTITY_VERSION,
    identity.title,
    seasonTuple(identity.season),
    identity.part,
    identity.installment,
  ])
}
