import { beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_MOUNT_CONFIG_AI_CONFIG } from '@/common/options/mountConfig/schema'
import { queryClient } from '@/common/queries/queryClient'
import { AiTitleParser } from './AiTitleParser'
import type { RawMedia, TitleParser } from './TitleParser'

const rpc = vi.hoisted(() => ({
  extractTitle: vi.fn(),
}))

vi.mock('@/common/rpcClient/background/client', () => ({
  chromeRpcClient: {
    extractTitle: rpc.extractTitle,
    remoteLog: () => Promise.resolve(),
  },
}))

const page: RawMedia = { kind: 'pageMeta', html: '<title>Show A</title>' }

function parse(raw = page) {
  const parser: TitleParser = new AiTitleParser(DEFAULT_MOUNT_CONFIG_AI_CONFIG)
  return parser.parse(raw, new AbortController().signal)
}

describe('AiTitleParser', () => {
  beforeEach(() => {
    queryClient.clear()
    rpc.extractTitle.mockReset()
  })

  it('reads the show the background found', async () => {
    rpc.extractTitle.mockResolvedValue({
      data: { isShow: true, title: 'Show A', episode: 2 },
    })

    expect(await parse()).toEqual({
      success: true,
      data: {
        title: 'Show A',
        episode: 2,
        source: 'ai',
        raw: { title: 'Show A' },
      },
    })
  })

  it('reads a page that is not a show as no media', async () => {
    rpc.extractTitle.mockResolvedValue({ data: { isShow: false } })

    expect(await parse()).toEqual({ success: true, data: null })
  })

  it('returns the error of a failed request', async () => {
    rpc.extractTitle.mockRejectedValue(new Error('quota exceeded'))

    expect(await parse()).toEqual({ success: false, error: 'quota exceeded' })
  })

  it('does not send page fields to the background', async () => {
    const result = await parse({
      kind: 'fields',
      title: 'Show A',
      policy: {} as never,
    })

    expect(result.success).toBe(false)
    expect(rpc.extractTitle).not.toHaveBeenCalled()
  })
})
