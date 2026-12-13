import type { ResolutionContext } from 'inversify'
import type { ILogger } from '@/common/Logger'
import {
  type StorageAreasApi,
  StorageAreasApiSymbol,
} from '@/common/platform/StorageAreasApi'
import {
  type ExtStorageType,
  selectStorageArea,
} from '@/common/storage/getStorageArea'
import { ReadinessService } from '../readinessService/ReadinessService'
import { OptionsService } from './OptionsService'
import type { OptionsSchema } from './types'

export type IOptionsServiceFactory = <T extends OptionsSchema>(
  key: string,
  defaultOptions: T,
  logger: ILogger,
  storageType?: ExtStorageType
) => OptionsService<T>

export const OptionsServiceFactory = Symbol.for('OptionsServiceFactory')

export function optionsServiceFactory(
  context: ResolutionContext
): IOptionsServiceFactory {
  return <T extends OptionsSchema>(
    key: string,
    defaultOptions: T,
    logger: ILogger,
    storageType: ExtStorageType = 'sync'
  ) => {
    const readinessService = context.get<ReadinessService>(ReadinessService)
    const storage = context.get<StorageAreasApi>(StorageAreasApiSymbol)
    return new OptionsService<T>(
      readinessService,
      key,
      defaultOptions,
      logger,
      selectStorageArea(storage, storageType)
    )
  }
}
