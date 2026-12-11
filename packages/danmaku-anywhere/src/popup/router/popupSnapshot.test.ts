import { describe, expect, it } from 'vitest'
import { readPopupSnapshot, RESTORE_MAX_IDLE_MS } from './popupSnapshot'

const NOW = 1_700_000_000_000

function seenAgo(idleMs: number, extra: object = {}) {
  return { path: '/search', lastSeenAt: NOW - idleMs, ...extra }
}

describe('readPopupSnapshot', () => {
  it('reads a snapshot with its search state and scroll offsets', () => {
    const value = seenAgo(1_000, {
      search: { keyword: 'frieren', providerId: 'example' },
      scroll: { searchPage: 640 },
    })
    expect(readPopupSnapshot(value, NOW)).toEqual(value)
  })

  it('reads a snapshot without search state', () => {
    expect(readPopupSnapshot(seenAgo(1_000), NOW)).toEqual(seenAgo(1_000))
  })

  it('reads a snapshot seen right at the idle limit', () => {
    expect(readPopupSnapshot(seenAgo(RESTORE_MAX_IDLE_MS), NOW)).not.toBeNull()
  })

  it('drops a snapshot once the popup has been closed past the idle limit', () => {
    expect(readPopupSnapshot(seenAgo(RESTORE_MAX_IDLE_MS + 1), NOW)).toBeNull()
  })

  it.each([
    undefined,
    null,
    42,
    '/styles',
    { path: '/styles' },
    seenAgo(1_000, { search: { providerId: 'example' } }),
    seenAgo(1_000, { scroll: { searchPage: 'top' } }),
  ])('drops the malformed value %j', (value) => {
    expect(readPopupSnapshot(value, NOW)).toBeNull()
  })
})
