import { describe, expect, it } from 'vitest'
import {
  hasExplicitRoute,
  resolveRestoreTarget,
  RESTORE_MAX_IDLE_MS,
} from './resolveRestoreTarget'
import { POPUP_DEFAULT_ROUTE, routes } from './router'

/**
 * Covers which route a reopened popup goes back to. Plain routes restore as
 * stored, routes whose page needs in-memory state restore to their parent,
 * unknown or malformed values restore nothing, a popup left closed for too
 * long starts over, and a popup opened at an explicit hash route is never
 * redirected.
 */

const NOW = 1_700_000_000_000

function resolveRaw(persisted: unknown) {
  return resolveRestoreTarget(persisted, routes, POPUP_DEFAULT_ROUTE, NOW)
}

function resolve(path: string, idleMs = 1_000) {
  return resolveRaw({ path, lastSeenAt: NOW - idleMs })
}

describe('resolveRestoreTarget', () => {
  it('restores a plain route as stored', () => {
    expect(resolve('/options/advanced')).toBe('/options/advanced')
  })

  it.each([
    ['/search/season', '/search'],
    ['/config/edit', '/config'],
    ['/config/add', '/config'],
    ['/config/integration-policy/edit', '/config/integration-policy'],
    ['/providers/editor', '/providers'],
  ])('restores %s to %s', (persisted, expected) => {
    expect(resolve(persisted)).toBe(expected)
  })

  it.each(['', '/', POPUP_DEFAULT_ROUTE, '/this/does/not/exist'])(
    'restores nothing for %j',
    (path) => {
      expect(resolve(path)).toBeNull()
    }
  )

  it.each([undefined, null, 42, '/styles', { path: '/styles' }])(
    'restores nothing for the malformed value %j',
    (persisted) => {
      expect(resolveRaw(persisted)).toBeNull()
    }
  )

  it('restores a route seen right at the idle limit', () => {
    expect(resolve('/styles', RESTORE_MAX_IDLE_MS)).toBe('/styles')
  })

  it('restores nothing once the popup has been closed past the idle limit', () => {
    expect(resolve('/styles', RESTORE_MAX_IDLE_MS + 1)).toBeNull()
  })
})

describe('hasExplicitRoute', () => {
  it.each(['', '#', '#/'])('treats %j as no route', (hash) => {
    expect(hasExplicitRoute(hash)).toBe(false)
  })

  it.each(['#/options/help', '#/mount', '#/search/season'])(
    'treats %s as an explicit route',
    (hash) => {
      expect(hasExplicitRoute(hash)).toBe(true)
    }
  )
})
