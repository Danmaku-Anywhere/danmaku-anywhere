import {
  type ContentScriptPlatform,
  installPlatform,
} from '@/common/platform/platform'
import type { StorageAreaApi } from '@/common/platform/StorageAreasApi'
import { createFakeEvent } from '@/standalone/fakeEvent'
import {
  createFakeExtensionRuntimeApi,
  type FakeExtensionRuntimeApi,
} from './createFakeExtensionRuntimeApi'
import {
  createFakeStorageAreasApi,
  type FakeStorageArea,
} from './createFakeStorageAreasApi'
import type { FakeBrowser } from './fakeBrowser'

export interface FakeContentScriptPlatform extends ContentScriptPlatform {
  runtime: FakeExtensionRuntimeApi
  storage: {
    local: FakeStorageArea
    sync: FakeStorageArea
    session?: StorageAreaApi
  }
}

function createClosedSessionArea(): StorageAreaApi {
  const denied = async () => {
    throw new Error('Access to storage is not allowed from this context.')
  }
  return {
    get: denied,
    set: denied,
    remove: denied,
    clear: denied,
    onChanged: createFakeEvent(),
  }
}

// What a content script sees when the extension never calls setAccessLevel:
// Chrome defines storage.session and rejects every call, Firefox leaves it
// undefined.
function createFakeContentScriptPlatform(
  browser: FakeBrowser = 'chrome'
): FakeContentScriptPlatform {
  const { local, sync } = createFakeStorageAreasApi()
  const storage: FakeContentScriptPlatform['storage'] = { local, sync }
  if (browser === 'chrome') {
    storage.session = createClosedSessionArea()
  }
  return {
    runtime: createFakeExtensionRuntimeApi(),
    storage,
    i18n: { getMessage: (messageName) => messageName },
    dom: { openOrClosedShadowRoot: (element) => element.shadowRoot },
  }
}

export function installFakeContentScriptPlatform(
  browser: FakeBrowser = 'chrome'
): FakeContentScriptPlatform {
  const fake = createFakeContentScriptPlatform(browser)
  installPlatform(fake)
  return fake
}
