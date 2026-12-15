import type { Container, Newable } from 'inversify'
import {
  type BookmarkApi,
  BookmarkNamespace,
} from './namespaces/BookmarkNamespace'
import {
  type DanmakuRenderApi,
  DanmakuRenderNamespace,
} from './namespaces/DanmakuRenderNamespace'
import {
  type EpisodeApi,
  EpisodeNamespace,
} from './namespaces/EpisodeNamespace'
import {
  type ExtensionOptionsApi,
  ExtensionOptionsNamespace,
} from './namespaces/ExtensionOptionsNamespace'
import { type MountApi, MountNamespace } from './namespaces/MountNamespace'
import {
  type ProviderConfigApi,
  ProviderConfigNamespace,
} from './namespaces/ProviderConfigNamespace'
import {
  type RuntimeApi,
  RuntimeNamespace,
} from './namespaces/RuntimeNamespace'
import { type SeasonApi, SeasonNamespace } from './namespaces/SeasonNamespace'
import {
  type StorageApi,
  StorageNamespace,
} from './namespaces/StorageNamespace'
import {
  buildRegistry,
  type DaEnv,
  type DevNamespace,
  type NamespaceDescription,
  type Registry,
} from './registry'

const NAMESPACE_TOKENS: readonly Newable<DevNamespace>[] = [
  ProviderConfigNamespace,
  StorageNamespace,
  ExtensionOptionsNamespace,
  RuntimeNamespace,
  SeasonNamespace,
  EpisodeNamespace,
  BookmarkNamespace,
  MountNamespace,
  DanmakuRenderNamespace,
]

interface DaApi {
  describe(): Promise<NamespaceDescription[]>
  help(): Promise<NamespaceDescription[]>
  providerConfig: ProviderConfigApi
  storage: StorageApi
  extensionOptions: ExtensionOptionsApi
  runtime: RuntimeApi
  season: SeasonApi
  episode: EpisodeApi
  bookmark: BookmarkApi
  mount: MountApi
  danmakuRender: DanmakuRenderApi
}

declare global {
  var __da: DaApi
}

export function attachDevApi(container: Container, env: DaEnv): Registry {
  if (env === 'prod') {
    throw new Error('attachDevApi must not be called in prod env')
  }
  const namespaces = NAMESPACE_TOKENS.map((Token) => container.get(Token))
  const registry = buildRegistry(namespaces, { env })
  globalThis.__da = registry.proxy as DaApi
  return registry
}
