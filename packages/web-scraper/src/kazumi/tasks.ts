import type {
  KazumiChapterResult,
  KazumiPolicy,
  KazumiSearchResult,
} from '@danmaku-anywhere/extension-protocol'
import { createJob, createTab, Logger } from '../utils.js'
import {
  type KazumiApiOptions,
  kazumiGetChaptersApi,
  kazumiSearchApi,
} from './api.js'

type XPathStepResult<T, Step extends keyof KazumiPolicy> =
  | { success: true; data: T }
  | { success: false; error: Step }

function invalidXPathError(policy: KazumiPolicy, step: keyof KazumiPolicy) {
  return new Error(
    `Invalid XPath in rule ${policy.name}, ${step}: ${policy[step]}`
  )
}

export const kazumiSearch = async (
  keyword: string,
  policy: KazumiPolicy,
  options: KazumiApiOptions = {}
): Promise<KazumiSearchResult[]> => {
  if (policy.searchMode === 'api') {
    return kazumiSearchApi(keyword, policy, options)
  }

  // Replace @keyword in the search URL with the actual keyword
  const searchUrl = policy.searchURL.replace(
    '@keyword',
    encodeURIComponent(keyword)
  )

  await using tabResource = await createTab(searchUrl)

  const { tabId } = tabResource

  const task = () =>
    chrome.scripting.executeScript<
      string[],
      XPathStepResult<
        KazumiSearchResult[],
        'searchList' | 'searchName' | 'searchResult'
      >
    >({
      target: { tabId },
      func: (searchList, searchName, searchResult) => {
        // helper functions must be inlined in the function body
        const findInvalidStep = <Step extends string>(
          steps: Record<Step, string>
        ) => {
          for (const [step, xpath] of Object.entries<string>(steps)) {
            try {
              document.createExpression(xpath)
            } catch {
              return step as Step
            }
          }
          return null
        }

        const evaluateXPath = (
          xpath: string,
          contextNode: Node = document
        ): Node[] => {
          const result = document.evaluate(
            xpath,
            contextNode,
            null,
            XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
            null
          )

          const nodes: Node[] = []
          for (let i = 0; i < result.snapshotLength; i++) {
            const node = result.snapshotItem(i)
            if (node) {
              nodes.push(node)
            }
          }

          return nodes
        }

        const evaluateXpathSingle = (
          path: string,
          parent: Node = window.document
        ) => {
          try {
            return document.evaluate(
              path,
              parent,
              null,
              XPathResult.FIRST_ORDERED_NODE_TYPE,
              null
            ).singleNodeValue
          } catch {
            return null
          }
        }

        const invalidStep = findInvalidStep({
          searchList,
          searchName: `.${searchName}`,
          searchResult: `.${searchResult}`,
        })
        if (invalidStep) {
          return { success: false, error: invalidStep }
        }

        const searchListNodes = evaluateXPath(searchList)

        const data = searchListNodes
          .map((listNode) => {
            // prepend "." to match from the current node instead of document root
            const nameNode = evaluateXpathSingle(`.${searchName}`, listNode)
            const resultNode = evaluateXpathSingle(`.${searchResult}`, listNode)

            const name = nameNode?.textContent?.trim() || ''
            const url =
              resultNode instanceof HTMLAnchorElement ? resultNode.href : ''

            if (!name || !url) {
              return null
            }
            return { name, url }
          })
          .filter((result) => result !== null) satisfies KazumiSearchResult[]

        return { success: true, data }
      },
      args: [policy.searchList, policy.searchName, policy.searchResult],
    })

  const job = createJob(task, (results) => {
    return results.length > 0 && !!results[0].result
  })

  Logger.debug('Looking for search results in page', searchUrl)

  const results = await job.run()
  const result = results[0].result

  if (!result) {
    throw new Error('Failed to search content')
  }
  if (!result.success) {
    throw invalidXPathError(policy, result.error)
  }
  return result.data
}

export const kazumiGetChapters = async (
  contentUrl: string,
  policy: KazumiPolicy,
  options: KazumiApiOptions = {}
): Promise<KazumiChapterResult[][]> => {
  if (policy.chapterMode === 'api') {
    return kazumiGetChaptersApi(contentUrl, policy, options)
  }

  await using tabResource = await createTab(contentUrl)

  const { tabId } = tabResource

  const task = () =>
    chrome.scripting.executeScript<
      string[],
      XPathStepResult<KazumiChapterResult[][], 'chapterRoads' | 'chapterResult'>
    >({
      target: { tabId },
      func: (chapterRoads, chapterResult) => {
        // helper functions must be inlined in the function body
        const findInvalidStep = <Step extends string>(
          steps: Record<Step, string>
        ) => {
          for (const [step, xpath] of Object.entries<string>(steps)) {
            try {
              document.createExpression(xpath)
            } catch {
              return step as Step
            }
          }
          return null
        }

        const evaluateXPath = (
          xpath: string,
          contextNode: Node = document
        ): Node[] => {
          const result = document.evaluate(
            xpath,
            contextNode,
            null,
            XPathResult.ORDERED_NODE_SNAPSHOT_TYPE,
            null
          )

          const nodes: Node[] = []
          for (let i = 0; i < result.snapshotLength; i++) {
            const node = result.snapshotItem(i)
            if (node) {
              nodes.push(node)
            }
          }

          return nodes
        }

        const invalidStep = findInvalidStep({
          chapterRoads,
          chapterResult: `.${chapterResult}`,
        })
        if (invalidStep) {
          return { success: false, error: invalidStep }
        }

        const chapterRoadNodes = evaluateXPath(chapterRoads)

        const data = chapterRoadNodes
          .map((roadNode) => {
            const chapterNodes = evaluateXPath(`.${chapterResult}`, roadNode)

            return chapterNodes
              .map((chapterNode) => {
                const name = chapterNode.textContent?.trim() || ''
                const url =
                  chapterNode instanceof HTMLAnchorElement
                    ? chapterNode.href
                    : ''

                if (!name || !url) {
                  return null
                }
                return {
                  name,
                  url,
                }
              })
              .filter(
                (result) => result !== null
              ) satisfies KazumiChapterResult[]
          })
          .filter((playList) => playList.length > 0)

        return { success: true, data }
      },
      args: [policy.chapterRoads, policy.chapterResult],
    })

  const job = createJob(task, (results) => {
    return results.length > 0 && !!results[0].result
  })

  Logger.debug('Looking for play lists in page', contentUrl)

  const results = await job.run()
  const result = results[0].result

  if (!result) {
    throw new Error('No chapters found')
  }
  if (!result.success) {
    throw invalidXPathError(policy, result.error)
  }
  return result.data
}
