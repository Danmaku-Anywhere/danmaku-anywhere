import { describe, expect, it } from 'vitest'
import { makeEpisode, makeSeason } from '@/tests/factories'
import { buildCommentUpload } from './commentUpload'

function build(
  comments: { p: string; m: string; cid?: number }[],
  ddpEpisodeId?: number
) {
  const season = makeSeason({
    manifestId: 'tencent',
    title: 'Show',
    year: 2011,
  })
  const body = buildCommentUpload(
    {
      ...makeEpisode({
        indexedId: 'ep-3',
        title: 'Arrival',
        episodeNumber: 3,
        comments,
      }),
      season,
    },
    ddpEpisodeId
  )
  return { body, upload: body === null ? null : JSON.parse(body) }
}

describe('buildCommentUpload', () => {
  it('holds exactly what the setting says, without the commenter', () => {
    const { upload } = build([
      { p: '1.5,1,16777215,user-1', m: ' hello ', cid: 7 },
      { p: '2,4,255', m: 'bye' },
    ])

    expect(upload).toEqual({
      v: 1,
      site: 'tencent',
      episodeId: 'ep-3',
      show: { title: 'Show', year: 2011 },
      episode: { number: 3, title: 'Arrival' },
      comments: [
        { p: '1.5,1,16777215', m: 'hello' },
        { p: '2,4,255', m: 'bye' },
      ],
    })
  })

  it('adds the DanDanPlay episode when one was found', () => {
    const { upload } = build([{ p: '1,1,255', m: 'hi' }], 123450003)
    expect(upload.ddpEpisodeId).toBe(123450003)
  })

  it('leaves out rows the endpoint refuses and cuts long text', () => {
    const { upload } = build([
      { p: '-1,1,255', m: 'before the start' },
      { p: '1,7,255', m: 'unsupported mode' },
      { p: '1,1,255', m: '   ' },
      { p: '1,1,255', m: 'x'.repeat(600) },
    ])

    expect(upload.comments).toEqual([{ p: '1,1,255', m: 'x'.repeat(500) }])
  })

  it('has nothing to send when no row is usable', () => {
    expect(build([{ p: 'broken', m: 'text' }]).body).toBeNull()
  })

  it('thins an episode over the count limit across its whole length', () => {
    const { upload } = build(
      Array.from({ length: 60_000 }, (_, i) => ({ p: `${i},1,1`, m: 'a' }))
    )

    expect(upload.comments).toHaveLength(30_000)
    expect(upload.comments[0].p).toBe('0,1,1')
    expect(upload.comments.at(-1).p).toBe('59998,1,1')
  })

  it('keeps the body under the size limit, counted in bytes', () => {
    const { body, upload } = build(
      Array.from({ length: 20_000 }, (_, i) => ({
        p: `${i},1,1`,
        m: '弹'.repeat(100),
      }))
    )

    const bytes = new TextEncoder().encode(body ?? '').length
    expect(bytes).toBeLessThanOrEqual(2 * 1024 * 1024)
    expect(bytes).toBeGreaterThan(1.8 * 1024 * 1024)
    expect(upload.comments.length).toBeGreaterThan(1000)
  })
})
