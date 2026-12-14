import type { Container } from 'inversify'
import { backgroundContainerModule } from '@/background/ioc'
import { LoggerSymbol } from '@/common/Logger'
import {
  type ReadinessGate,
  ReadinessService,
} from '@/common/options/readinessService/ReadinessService'
import {
  type ExtensionRuntimeApi,
  ExtensionRuntimeApiSymbol,
} from '@/common/platform/ExtensionRuntimeApi'
import {
  type StorageAreasApi,
  StorageAreasApiSymbol,
} from '@/common/platform/StorageAreasApi'
import {
  createTestContainer,
  type TestContainerOverride,
} from './createTestContainer'
import { silentLogger } from './silentLogger'

interface UpgradeContainerOptions {
  ready?: boolean
  storage?: StorageAreasApi
  runtime?: ExtensionRuntimeApi
}

// With ready, store reads and writes go through without every other store
// having been upgraded first, so a test can upgrade or seed one store alone.
export function createUpgradeContainer({
  ready = true,
  storage,
  runtime,
}: UpgradeContainerOptions = {}): Container {
  const overrides: TestContainerOverride<unknown>[] = [
    { identifier: LoggerSymbol, value: silentLogger },
  ]
  if (storage) {
    overrides.push({ identifier: StorageAreasApiSymbol, value: storage })
  }
  if (runtime) {
    overrides.push({ identifier: ExtensionRuntimeApiSymbol, value: runtime })
  }
  if (ready) {
    const alwaysReady: ReadinessGate = {
      waitUntilReady: () => Promise.resolve(),
    }
    overrides.push({ identifier: ReadinessService, value: alwaysReady })
  }
  return createTestContainer([backgroundContainerModule], overrides)
}
