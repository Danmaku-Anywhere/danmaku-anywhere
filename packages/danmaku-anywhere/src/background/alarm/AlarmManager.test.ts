import { describe, expect, it, vi } from 'vitest'
import { backgroundContainerModule } from '@/background/ioc'
import { DanmakuService } from '@/background/services/persistence/DanmakuService'
import { ProviderService } from '@/background/services/providers/ProviderService'
import { LoggerSymbol } from '@/common/Logger'
import { ExtensionOptionsService } from '@/common/options/extensionOptions/service'
import { AlarmsApiSymbol } from '@/common/platform/AlarmsApi'
import { createTestContainer } from '@/tests/createTestContainer'
import { createFakeAlarmsApi } from '@/tests/platform/createFakeAlarmsApi'
import { silentLogger } from '@/tests/silentLogger'
import { AlarmManager } from './AlarmManager'

/**
 * AlarmManager owns the extension's alarms. Verifies that setup registers
 * the periodic manifest-refresh alarm and that, when only that alarm fires, the
 * handler delegates to ProviderService.syncCatalog (and ignores other alarms),
 * so the catalog stays current on a schedule.
 */

describe('AlarmManager manifest refresh', () => {
  it('creates the refresh alarm and runs syncCatalog only when it fires', async () => {
    const syncCatalog = vi.fn(async () => {})
    const onChange = vi.fn<ExtensionOptionsService['onChange']>()
    const get = vi.fn(async () => ({
      retentionPolicy: { enabled: false, deleteCommentsAfter: 0 },
    }))
    const alarms = createFakeAlarmsApi()

    const manager = createTestContainer(
      [backgroundContainerModule],
      [
        { identifier: DanmakuService, value: {} },
        { identifier: ExtensionOptionsService, value: { onChange, get } },
        { identifier: ProviderService, value: { syncCatalog } },
        { identifier: LoggerSymbol, value: silentLogger },
        { identifier: AlarmsApiSymbol, value: alarms },
      ]
    ).get(AlarmManager)

    manager.setup()
    await new Promise((resolve) => setTimeout(resolve, 0))

    expect(await alarms.get('refresh-manifests')).toMatchObject({
      periodInMinutes: expect.any(Number),
    })

    await alarms.fire('refresh-manifests')
    expect(syncCatalog).toHaveBeenCalledTimes(1)

    syncCatalog.mockClear()
    await alarms.fire('some-other-alarm')
    expect(syncCatalog).not.toHaveBeenCalled()
  })
})
