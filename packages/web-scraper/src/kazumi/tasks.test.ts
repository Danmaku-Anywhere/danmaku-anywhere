// @vitest-environment jsdom
import type { KazumiPolicy } from '@danmaku-anywhere/extension-protocol'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createTab } from '../utils.js'
import { kazumiGetChapters, kazumiSearch } from './tasks.js'

/**
 * A rule whose search or chapter step runs through an API must reach the API
 * implementation without opening a tab; an xpath step still opens one. Rules
 * stored before the mode fields existed have no mode, and behave as xpath.
 */

const { searchApiMock, chaptersApiMock } = vi.hoisted(() => ({
  searchApiMock: vi.fn(),
  chaptersApiMock: vi.fn(),
}))

vi.mock('./api.js', () => ({
  kazumiSearchApi: searchApiMock,
  kazumiGetChaptersApi: chaptersApiMock,
}))

vi.mock('../utils.js', async (importOriginal) => ({
  createTab: vi.fn(),
  createJob: (await importOriginal<typeof import('../utils.js')>()).createJob,
  Logger: { debug: vi.fn() },
}))

const browser = {
  scripting: {
    executeScript: async ({
      func,
      args,
    }: {
      func: (...args: string[]) => unknown
      args: string[]
    }) => {
      try {
        return [{ result: func(...args) }]
      } catch {
        return [{ result: undefined }]
      }
    },
  },
}

const xpathPolicy: KazumiPolicy = {
  api: '4',
  type: 'anime',
  name: '7sefun',
  version: '1.3',
  muliSources: true,
  useWebview: true,
  useNativePlayer: true,
  usePost: false,
  useLegacyParser: false,
  userAgent: '',
  baseURL: 'https://www.7sefun.top/',
  searchMode: 'xpath',
  chapterMode: 'xpath',
  searchURL: 'https://www.7sefun.top/vodsearch/-------------.html?wd=@keyword',
  searchList: '//div',
  searchName: '//div[2]/text()',
  searchResult: '//a',
  chapterRoads: '//div',
  chapterResult: '//a',
  referer: '',
}

const apiSearchPolicy: KazumiPolicy = {
  ...xpathPolicy,
  name: 'dalvdm',
  searchMode: 'api',
  searchURL: '',
  searchList: '',
  searchName: '',
  searchResult: '',
}

const apiChapterPolicy: KazumiPolicy = {
  ...xpathPolicy,
  name: 'xfdmnext',
  chapterMode: 'api',
  chapterRoads: '',
  chapterResult: '',
}

describe('api mode routing', () => {
  beforeEach(() => {
    vi.mocked(createTab).mockReset()
    searchApiMock.mockReset()
    chaptersApiMock.mockReset()
  })

  it('kazumiSearch asks the API implementation for an api search rule', async () => {
    const results = [{ name: 'Show', url: 'https://example.com/show' }]
    searchApiMock.mockResolvedValue(results)

    await expect(
      kazumiSearch(browser, 'keyword', apiSearchPolicy)
    ).resolves.toEqual(results)
    expect(searchApiMock).toHaveBeenCalledWith('keyword', apiSearchPolicy, {})
    expect(createTab).not.toHaveBeenCalled()
  })

  it('hands the request options to the API implementation', async () => {
    searchApiMock.mockResolvedValue([])
    chaptersApiMock.mockResolvedValue([])
    const options = { setSessionHeader: vi.fn(), timeoutMs: 5 }

    await kazumiSearch(browser, 'keyword', apiSearchPolicy, options)
    await kazumiGetChapters(
      browser,
      'https://example.com/show',
      apiChapterPolicy,
      options
    )

    expect(searchApiMock).toHaveBeenCalledWith(
      'keyword',
      apiSearchPolicy,
      options
    )
    expect(chaptersApiMock).toHaveBeenCalledWith(
      'https://example.com/show',
      apiChapterPolicy,
      options
    )
  })

  it('kazumiGetChapters asks the API implementation for an api chapter rule', async () => {
    const roads = [[{ name: '1', url: 'https://example.com/1' }]]
    chaptersApiMock.mockResolvedValue(roads)

    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', apiChapterPolicy)
    ).resolves.toEqual(roads)
    expect(chaptersApiMock).toHaveBeenCalledWith(
      'https://example.com/show',
      apiChapterPolicy,
      {}
    )
    expect(createTab).not.toHaveBeenCalled()
  })

  it('does not call the API implementation for an xpath rule', async () => {
    vi.mocked(createTab).mockRejectedValue(new Error('tab opened'))

    await expect(kazumiSearch(browser, 'keyword', xpathPolicy)).rejects.toThrow(
      'tab opened'
    )
    expect(searchApiMock).not.toHaveBeenCalled()
  })

  it('kazumiGetChapters still runs for an api search rule with xpath chapters', async () => {
    vi.mocked(createTab).mockRejectedValue(new Error('tab opened'))

    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', apiSearchPolicy)
    ).rejects.toThrow('tab opened')
    expect(createTab).toHaveBeenCalledWith(browser, 'https://example.com/show')
    expect(chaptersApiMock).not.toHaveBeenCalled()
  })
})

describe('rules stored before modes existed', () => {
  const { searchMode: _, chapterMode: __, ...withoutModes } = xpathPolicy
  const storedPolicy = withoutModes as KazumiPolicy

  beforeEach(() => {
    vi.mocked(createTab).mockReset()
    vi.mocked(createTab).mockRejectedValue(new Error('tab opened'))
  })

  it('kazumiSearch still opens the search page', async () => {
    await expect(
      kazumiSearch(browser, 'keyword', storedPolicy)
    ).rejects.toThrow('tab opened')
    expect(createTab).toHaveBeenCalledTimes(1)
  })

  it('kazumiGetChapters still opens the content page', async () => {
    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', storedPolicy)
    ).rejects.toThrow('tab opened')
    expect(createTab).toHaveBeenCalledWith(browser, 'https://example.com/show')
  })
})

describe('xpath steps', () => {
  beforeEach(() => {
    document.body.innerHTML = `
      <div class="item"><span class="name">Show</span><a href="https://example.com/show">open</a></div>
      <ol class="tvt-watch-episodes">
        <li><a href="https://example.com/1">1</a></li>
        <li><a href="https://example.com/2">2</a></li>
      </ol>`
    vi.mocked(createTab).mockReset()
    vi.mocked(createTab).mockResolvedValue({
      tab: {} as chrome.tabs.Tab,
      tabId: 1,
      [Symbol.asyncDispose]: async () => {},
    })
  })

  const pagePolicy: KazumiPolicy = {
    ...xpathPolicy,
    name: 'TvTFun',
    searchList: "//div[@class='item']",
    searchName: "//span[@class='name']",
    searchResult: '//a',
    chapterRoads: "//ol[contains(@class, 'tvt-watch-episodes')]",
    chapterResult: '//li/a',
  }

  it('kazumiGetChapters returns the roads for valid selectors', async () => {
    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', pagePolicy)
    ).resolves.toEqual([
      [
        { name: '1', url: 'https://example.com/1' },
        { name: '2', url: 'https://example.com/2' },
      ],
    ])
  })

  it('kazumiGetChapters rejects at once on a selector that is not XPath', async () => {
    const policy = {
      ...pagePolicy,
      chapterRoads: "//ol[@class*='tvt-watch-episodes']",
    }

    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', policy)
    ).rejects.toThrow(
      "Invalid XPath in rule TvTFun, chapterRoads: //ol[@class*='tvt-watch-episodes']"
    )
  }, 1000)

  it('kazumiGetChapters names chapterResult when that selector is not XPath', async () => {
    const policy = { ...pagePolicy, chapterResult: "//a[@href^='https']" }

    await expect(
      kazumiGetChapters(browser, 'https://example.com/show', policy)
    ).rejects.toThrow(
      "Invalid XPath in rule TvTFun, chapterResult: //a[@href^='https']"
    )
  }, 1000)

  it('kazumiSearch returns the results for valid selectors', async () => {
    await expect(kazumiSearch(browser, 'Show', pagePolicy)).resolves.toEqual([
      { name: 'Show', url: 'https://example.com/show' },
    ])
  })

  it('kazumiSearch rejects at once on a selector that is not XPath', async () => {
    const policy = { ...pagePolicy, searchName: "//span[@class*='name']" }

    await expect(kazumiSearch(browser, 'Show', policy)).rejects.toThrow(
      "Invalid XPath in rule TvTFun, searchName: //span[@class*='name']"
    )
  }, 1000)
})
