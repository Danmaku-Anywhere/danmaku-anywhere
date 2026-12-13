export interface ScriptingApi {
  executeScript<Args extends unknown[], Result>(
    injection: chrome.scripting.ScriptInjection<Args, Result>
  ): Promise<chrome.scripting.InjectionResult<Awaited<Result>>[]>
  getRegisteredContentScripts(
    filter?: chrome.scripting.ContentScriptFilter
  ): Promise<chrome.scripting.RegisteredContentScript[]>
  registerContentScripts(
    scripts: chrome.scripting.RegisteredContentScript[]
  ): Promise<void>
  updateContentScripts(
    scripts: chrome.scripting.RegisteredContentScript[]
  ): Promise<void>
  unregisterContentScripts(
    filter?: chrome.scripting.ContentScriptFilter
  ): Promise<void>
}

export const ScriptingApiSymbol = Symbol.for('ScriptingApi')
