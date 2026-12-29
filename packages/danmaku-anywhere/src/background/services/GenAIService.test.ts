import { afterEach, describe, expect, it, vi } from 'vitest'
import { ApiAddressService } from '@/common/apiAddress/ApiAddressService'
import { DEFAULT_MOUNT_CONFIG_AI_CONFIG } from '@/common/options/mountConfig/schema'
import { silentLogger } from '@/tests/silentLogger'
import { GenAIService } from './GenAIService'

function createService() {
  return new GenAIService(
    silentLogger,
    null as never,
    new ApiAddressService(silentLogger)
  )
}

function respondWith(body: unknown) {
  return vi
    .spyOn(globalThis, 'fetch')
    .mockResolvedValue(Response.json(body, { status: 200 }))
}

const extracted = {
  isShow: true,
  title: 'Bluey S01',
  episode: 1,
  altTitles: ['Bluey'],
  episodeTitle: '',
}

describe('GenAIService.extractTitle with the built-in provider', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('runs the extractTitle task on the backend', async () => {
    const fetchMock = respondWith({
      success: true,
      task: 'extractTitle',
      data: extracted,
    })

    const result = await createService().extractTitle(
      '<title>Bluey S01 E01</title>',
      DEFAULT_MOUNT_CONFIG_AI_CONFIG
    )

    expect(result).toEqual(extracted)
    const [url, init] = fetchMock.mock.calls[0]
    expect(String(url)).toMatch(/\/llm\/v2\/run$/)
    expect(JSON.parse(String(init?.body))).toEqual({
      task: 'extractTitle',
      input: '<title>Bluey S01 E01</title>',
    })
  })

  it('fails when the backend finds no title', async () => {
    respondWith({
      success: true,
      task: 'extractTitle',
      data: { ...extracted, isShow: false, title: '  ' },
    })

    await expect(
      createService().extractTitle(
        '<title>Some news page</title>',
        DEFAULT_MOUNT_CONFIG_AI_CONFIG
      )
    ).rejects.toThrow('No title found')
  })
})
