import { describe, expect, it } from 'vitest'
import { DanmakuSourceType } from '@/common/danmaku/enums'
import type { PipelineEntry } from '@/common/rpcClient/background/types'
import { panelEntriesEqual } from './panelEntryEqual'

/**
 * Exercises the equality predicate used to deduplicate panel-state broadcasts.
 * Equal entries skip a broadcast; a difference in any field triggers one.
 */

function makeEntry(over: Partial<PipelineEntry> = {}): PipelineEntry {
  return { source: 'pipeline', substate: 'noMatch', ...over }
}

describe('panelEntriesEqual', () => {
  it('treats separate entries with the same values as equal', () => {
    const fields: Partial<PipelineEntry> = {
      substate: 'mounted',
      commentCount: 42,
      provider: DanmakuSourceType.Bilibili,
      media: { title: 'Show', episode: 3, episodeTitle: 'Ep' },
    }
    expect(panelEntriesEqual(makeEntry(fields), makeEntry(fields))).toBe(true)
    expect(panelEntriesEqual(makeEntry(), makeEntry())).toBe(true)
  })

  it.each<[string, Partial<PipelineEntry>, Partial<PipelineEntry>]>([
    ['substate', { substate: 'loading' }, { substate: 'noMatch' }],
    ['commentCount', { commentCount: 10 }, { commentCount: 11 }],
    ['commentCount presence', { commentCount: 0 }, {}],
    [
      'provider',
      { provider: DanmakuSourceType.Bilibili },
      { provider: DanmakuSourceType.DanDanPlay },
    ],
    ['media presence', { media: { title: 'Show' } }, {}],
    ['media title', { media: { title: 'A' } }, { media: { title: 'B' } }],
    [
      'media episode',
      { media: { title: 'S', episode: 1 } },
      { media: { title: 'S', episode: 2 } },
    ],
    [
      'media episodeTitle',
      { media: { title: 'S', episodeTitle: 'A' } },
      { media: { title: 'S', episodeTitle: 'B' } },
    ],
    [
      'media seasonDecorator',
      { media: { title: 'S', seasonDecorator: '1' } },
      { media: { title: 'S', seasonDecorator: '2' } },
    ],
    [
      'media originalTitle',
      { media: { title: 'S', originalTitle: 'A' } },
      { media: { title: 'S', originalTitle: 'B' } },
    ],
  ])('detects a different %s', (_, a, b) => {
    expect(panelEntriesEqual(makeEntry(a), makeEntry(b))).toBe(false)
  })
})
