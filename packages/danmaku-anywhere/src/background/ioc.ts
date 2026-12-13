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
import { type AlarmsApi, AlarmsApiSymbol } from '@/common/platform/AlarmsApi'
import { ChromeNetRequestApi } from '@/common/platform/ChromeNetRequestApi'
import {
  type NetRequestApi,
  NetRequestApiSymbol,
} from '@/common/platform/NetRequestApi'
import { platform } from '@/common/platform/platform'
import {
  type ScriptingApi,
  ScriptingApiSymbol,
} from '@/common/platform/ScriptingApi'
import { type TabsApi, TabsApiSymbol } from '@/common/platform/TabsApi'
import { Logger } from './backgroundLogger'

export const backgroundContainerModule = new ContainerModule((options) => {
  const { bind } = options
  bindOptionStores(options)
  bind(OptionStoreDescriptors).toConstantValue(OPTION_STORES)

  bind<IOptionsServiceFactory>(OptionsServiceFactory).toFactory(
    optionsServiceFactory
  )

  bind<ILogger>(LoggerSymbol).toConstantValue(Logger)

  bind<TabsApi>(TabsApiSymbol).toDynamicValue(() => platform.tabs)
  bind<ScriptingApi>(ScriptingApiSymbol).toDynamicValue(
    () => platform.scripting
  )
  bind<AlarmsApi>(AlarmsApiSymbol).toDynamicValue(() => platform.alarms)
  // The standalone shim's declarativeNetRequest is a Proxy that answers any
  // property, `then` included, so binding it directly makes Inversify treat it
  // as a promise and refuse to resolve it synchronously.
  bind<NetRequestApi>(NetRequestApiSymbol).to(ChromeNetRequestApi)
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
