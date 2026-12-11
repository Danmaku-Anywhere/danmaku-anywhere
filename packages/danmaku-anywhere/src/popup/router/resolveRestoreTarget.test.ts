import { describe, expect, it } from 'vitest'
import { hasExplicitRoute, resolveRestoreTarget } from './resolveRestoreTarget'
import {
  POPUP_DEFAULT_ROUTE,
  POPUP_RESTORE_MAX_IDLE_MS,
  routes,
} from './router'

/**
 * Covers which route a reopened popup goes back to. Plain routes restore as
 * stored, routes whose page needs in-memory state restore to their parent,
 * unknown routes are reported invalid, a popup left closed for too long
 * starts over, and a popup opened at an explicit hash route is never
 * redirected.
 */

const NOW = 1_700_000_000_000

function resolveRaw(persisted: unknown) {
  return resolveRestoreTarget(persisted, {
    routes,
    defaultRoute: POPUP_DEFAULT_ROUTE,
    now: NOW,
    maxIdleMs: POPUP_RESTORE_MAX_IDLE_MS,
  })
}

function resolve(path: string, idleMs = 1_000) {
  return resolveRaw({ path, lastSeenAt: NOW - idleMs })
}

describe('resolveRestoreTarget', () => {
  it('restores a plain route as stored', () => {
    expect(resolve('/options/advanced')).toEqual({
      kind: 'restore',
      path: '/options/advanced',
    })
  })

  it.each([
    ['/search/season', '/search'],
    ['/config/edit', '/config'],
    ['/config/add', '/config'],
    ['/config/integration-policy/edit', '/config/integration-policy'],
    ['/providers/editor', '/providers'],
  ])('restores %s to %s', (persisted, expected) => {
    expect(resolve(persisted)).toEqual({ kind: 'restore', path: expected })
  })

  it.each(['', '/', POPUP_DEFAULT_ROUTE])('restores nothing for %j', (path) => {
    expect(resolve(path)).toEqual({ kind: 'none' })
  })

  it.each([undefined, null, 42, '/styles', { path: '/styles' }])(
    'restores nothing for the malformed value %j',
    (persisted) => {
      expect(resolveRaw(persisted)).toEqual({ kind: 'none' })
    }
  )

  it('restores a route seen right at the idle limit', () => {
    expect(resolve('/styles', POPUP_RESTORE_MAX_IDLE_MS)).toEqual({
      kind: 'restore',
      path: '/styles',
    })
  })

  it('restores nothing once the popup has been closed past the idle limit', () => {
    expect(resolve('/styles', POPUP_RESTORE_MAX_IDLE_MS + 1)).toEqual({
      kind: 'none',
    })
  })

  it('reports an unknown route as invalid', () => {
    expect(resolve('/this/does/not/exist')).toEqual({ kind: 'invalid' })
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
