import type { ScriptingApi } from '@/common/platform/ScriptingApi'

type RegisteredScript = chrome.scripting.RegisteredContentScript

export interface FakeScriptingApi extends ScriptingApi {
  registry: Map<string, RegisteredScript>
}

export async function runInjectedFunc<Args extends unknown[], Result>(
  injection: chrome.scripting.ScriptInjection<Args, Result>
): Promise<Awaited<Result> | undefined> {
  if (!injection.func) {
    return undefined
  }
  if ('args' in injection) {
    return await injection.func(...injection.args)
  }
  return await injection.func()
}

// Keeps registered content scripts in memory and fails the way Chrome does on
// a duplicate or unknown id. executeScript runs the function against the test
// document; tests that inject into specific tabs replace it.
export function createFakeScriptingApi(
  initial: RegisteredScript[] = []
): FakeScriptingApi {
  const registry = new Map(
    initial.map((script) => {
      return [script.id, script]
    })
  )

  return {
    registry,
    executeScript: async (injection) => {
      const result = await runInjectedFunc(injection)
      return [{ frameId: 0, documentId: '', result }]
    },
    getRegisteredContentScripts: async (filter) => {
      return [...registry.values()].filter((script) => {
        return !filter?.ids || filter.ids.includes(script.id)
      })
    },
    registerContentScripts: async (scripts) => {
      for (const script of scripts) {
        if (registry.has(script.id)) {
          throw new Error(`Duplicate script ID '${script.id}'`)
        }
        registry.set(script.id, script)
      }
    },
    updateContentScripts: async (scripts) => {
      for (const script of scripts) {
        const existing = registry.get(script.id)
        if (!existing) {
          throw new Error(`No script with ID '${script.id}'`)
        }
        registry.set(script.id, { ...existing, ...script })
      }
    },
    unregisterContentScripts: async (filter) => {
      for (const id of filter?.ids ?? [...registry.keys()]) {
        registry.delete(id)
      }
    },
  }
}
