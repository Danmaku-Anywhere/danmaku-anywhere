import { injectable } from 'inversify'
import type { ScriptingApi } from './ScriptingApi'

@injectable('Singleton')
export class ChromeScriptingApi implements ScriptingApi {
  executeScript<Args extends unknown[], Result>(
    injection: chrome.scripting.ScriptInjection<Args, Result>
  ) {
    return chrome.scripting.executeScript(injection)
  }

  getRegisteredContentScripts(filter?: chrome.scripting.ContentScriptFilter) {
    return chrome.scripting.getRegisteredContentScripts(filter)
  }

  registerContentScripts(scripts: chrome.scripting.RegisteredContentScript[]) {
    return chrome.scripting.registerContentScripts(scripts)
  }

  updateContentScripts(scripts: chrome.scripting.RegisteredContentScript[]) {
    return chrome.scripting.updateContentScripts(scripts)
  }

  unregisterContentScripts(filter?: chrome.scripting.ContentScriptFilter) {
    return chrome.scripting.unregisterContentScripts(filter)
  }
}
