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
import { ChromeAlarmsApi } from '@/common/platform/ChromeAlarmsApi'
import { ChromeNetRequestApi } from '@/common/platform/ChromeNetRequestApi'
import { ChromeScriptingApi } from '@/common/platform/ChromeScriptingApi'
import { ChromeTabsApi } from '@/common/platform/ChromeTabsApi'
import {
  type NetRequestApi,
  NetRequestApiSymbol,
} from '@/common/platform/NetRequestApi'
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

  bind<TabsApi>(TabsApiSymbol).to(ChromeTabsApi)
  bind<ScriptingApi>(ScriptingApiSymbol).to(ChromeScriptingApi)
  bind<AlarmsApi>(AlarmsApiSymbol).to(ChromeAlarmsApi)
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
