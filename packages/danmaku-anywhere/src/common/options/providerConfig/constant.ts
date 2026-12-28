import { DanDanChConvert } from '@danmaku-anywhere/backend-sdk/ddp'
import {
  DanmakuSourceType,
  PROVIDER_TO_BUILTIN_ID,
} from '@danmaku-anywhere/danmaku-model'
import { getRandomUUID } from '@/common/utils/utils'
import type { ProviderConfig } from './schema'

export const PROXY_DDP_BASE_URL = `${import.meta.env.VITE_PROXY_URL}/ddp`

export const COMMENT_UPLOAD_URL = `${PROXY_DDP_BASE_URL}/collect/comments`

export interface AutoImportProvider {
  manifestId: string
  configValues: Record<string, unknown>
}

export const AUTO_IMPORT_PROVIDERS: AutoImportProvider[] = [
  {
    manifestId: PROVIDER_TO_BUILTIN_ID[DanmakuSourceType.DanDanPlay],
    configValues: {
      baseUrl: PROXY_DDP_BASE_URL,
      chConvert: DanDanChConvert.None,
    },
  },
  {
    manifestId: PROVIDER_TO_BUILTIN_ID[DanmakuSourceType.Tencent],
    configValues: {},
  },
]

// id equals manifestId; season providerConfigId references depend on it.
export function autoImportToProviderConfig(
  entry: AutoImportProvider,
  name: string
): ProviderConfig {
  return {
    id: entry.manifestId,
    manifestId: entry.manifestId,
    name,
    enabled: true,
    configValues: { ...entry.configValues },
  }
}

export function createDefaultProviderConfig(
  manifestId: string,
  name: string
): ProviderConfig | undefined {
  const entry = AUTO_IMPORT_PROVIDERS.find((e) => e.manifestId === manifestId)
  return entry ? autoImportToProviderConfig(entry, name) : undefined
}

export function createCustomDanDanPlayProvider(
  input: Partial<ProviderConfig> = {}
): ProviderConfig {
  const inputValues = (input.configValues ?? {}) as {
    baseUrl?: string
    auth?: { enabled?: boolean; headers?: { key: string; value: string }[] }
  }
  return {
    id: input.id ?? getRandomUUID(),
    manifestId: PROVIDER_TO_BUILTIN_ID[DanmakuSourceType.DanDanPlay],
    name: input.name ?? 'DanDanPlay',
    enabled: true,
    configValues: {
      baseUrl: inputValues.baseUrl ?? '',
      auth: {
        enabled: inputValues.auth?.enabled ?? false,
        headers: inputValues.auth?.headers ?? [],
      },
    },
  }
}
