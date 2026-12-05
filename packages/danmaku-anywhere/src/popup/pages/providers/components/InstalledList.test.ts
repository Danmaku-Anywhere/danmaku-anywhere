import { describe, expect, it } from 'vitest'
import type { ProviderManifestInfo } from '@/common/rpcClient/background/types'
import { versionSubtitle } from './InstalledList'

describe('versionSubtitle', () => {
  it('shows the manifest version when the manifest is resolved', () => {
    const manifest: ProviderManifestInfo = {
      id: 'dandanplay',
      name: 'DanDanPlay',
      version: '0.5.0',
      kind: 'preinstalled',
    }

    expect(versionSubtitle(manifest)).toBe('v0.5.0')
  })

  it('is empty while the manifest has not resolved', () => {
    expect(versionSubtitle(undefined)).toBe('')
  })
})
