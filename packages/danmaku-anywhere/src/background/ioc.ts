import 'reflect-metadata'
import { Container, ContainerModule } from 'inversify'
import { type ILogger, LoggerSymbol } from '@/common/Logger'
import { bindOptionStores } from '@/common/options/bindOptionStores'
import {
  type IOptionsServiceFactory,
  OptionsServiceFactory,
  optionsServiceFactory,
} from '@/common/options/optionsService/OptionServiceFactory'
import {
  OPTION_STORES,
  OptionStoreDescriptors,
} from '@/common/options/optionStores'
import { bindPlatformApis } from '@/common/platform/bindPlatformApis'
import { Logger } from './backgroundLogger'

export const backgroundContainerModule = new ContainerModule((options) => {
  const { bind } = options
  bindOptionStores(options)
  bindPlatformApis(options)
  bind(OptionStoreDescriptors).toConstantValue(OPTION_STORES)

  bind<IOptionsServiceFactory>(OptionsServiceFactory).toFactory(
    optionsServiceFactory
  )

  bind<ILogger>(LoggerSymbol).toConstantValue(Logger)
})

export function createBackgroundContainer(): Container {
  const backgroundContainer = new Container({
    autobind: true,
    defaultScope: 'Singleton',
  })
  backgroundContainer.load(backgroundContainerModule)
  return backgroundContainer
}

export const container = createBackgroundContainer()
