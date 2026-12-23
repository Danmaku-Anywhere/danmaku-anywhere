import { toIdentity } from '@danmaku-anywhere/media-title'
import { describe, expect, it } from 'vitest'
import {
  MAX_SIGHTINGS,
  type Sighting,
  TitleMapping,
  withSighting,
} from './TitleMapping'

const DAY = 24 * 60 * 60 * 1000

function seen(host: string) {
  return {
    host,
    raw: { title: 'Show' },
    parsedBy: 'rules' as const,
    parserVersion: 1,
  }
}

function mapping(now = 1000) {
  return TitleMapping.create({
    identity: toIdentity({ title: 'Show', season: { kind: 'number', n: 2 } }),
    displayTitle: 'Show',
    origin: 'auto',
    now,
  })
}

describe('withSighting', () => {
  it('writes nothing for the same sighting within a day', () => {
    const first = withSighting([], seen('a.example'), 0) ?? []

    expect(withSighting(first, seen('a.example'), DAY - 1)).toBeNull()
    expect(withSighting(first, seen('a.example'), DAY + 1)).toEqual([
      expect.objectContaining({ firstSeen: 0, lastSeen: DAY + 1, count: 2 }),
    ])
  })

  it('counts every episode of a show on one host as one sighting', () => {
    const first =
      withSighting(
        [],
        { ...seen('a.example'), raw: { title: 'Show', episode: '1' } },
        0
      ) ?? []

    const next = withSighting(
      first,
      { ...seen('a.example'), raw: { title: 'Show', episode: '2' } },
      1
    )

    expect(next).toBeNull()
  })

  it('keeps only the start of a long raw title', () => {
    const long = 'x'.repeat(1000)

    const [sighting] =
      withSighting([], { ...seen('a.example'), raw: { title: long } }, 0) ?? []

    expect(sighting.raw.title).toHaveLength(200)
  })

  it('evicts the least recently seen sighting when full', () => {
    let sightings: Sighting[] = []
    for (let i = 0; i < MAX_SIGHTINGS; i++) {
      sightings = withSighting(sightings, seen(`h${i}.example`), i) ?? sightings
    }

    const next = withSighting(sightings, seen('new.example'), 100) ?? []

    expect(next).toHaveLength(MAX_SIGHTINGS)
    expect(next.map((s) => s.host)).not.toContain('h0.example')
    expect(next.map((s) => s.host)).toContain('new.example')
  })
})

describe('TitleMapping', () => {
  it('moves the version forward on every change, even within one millisecond', () => {
    const created = mapping(1000)
    const linked = created.withLink('p1', 7, 'auto-search', 1000)
    const relinked = linked.withLink('p1', 8, 'auto-search', 1000)

    expect(linked.updatedAt).toBeGreaterThan(created.updatedAt)
    expect(relinked.updatedAt).toBeGreaterThan(linked.updatedAt)
  })

  it('leaves the version alone when only sightings change', () => {
    const linked = mapping().withLink('p1', 7, 'auto-search', 2000)
    const sighted = linked.withSightings(
      withSighting([], seen('a.example'), 5000) ?? []
    )

    expect(sighted.updatedAt).toBe(linked.updatedAt)
    expect(sighted.sightings).toHaveLength(1)
  })

  it('keeps seasonIds in step with the linked seasons', () => {
    const linked = mapping()
      .withLink('p1', 7, 'auto-search', 2000)
      .withLink('p2', 9, 'picked', 2001)

    expect(linked.seasonIds.toSorted((a, b) => a - b)).toEqual([7, 9])
    expect(linked.withoutSeasonId(7, 2002).seasonIds).toEqual([9])
    expect(linked.withoutProvider('p2', 2003).seasonIds).toEqual([7])
  })
})
