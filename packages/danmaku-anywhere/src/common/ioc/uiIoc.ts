import 'reflect-metadata'
import { Container, ContainerModule } from 'inversify'
import { IS_DA_E2E } from '@/common/constants'
import {
  type IOptionsServiceFactory,
  OptionsServiceFactory,
  optionsServiceFactory,
} from '@/common/options/optionsService/OptionServiceFactory'
import {
  type IMaskProviderFactory,
  MaskProviderFactory,
  maskProviderFactory,
  mockMaskProviderFactory,
} from '@/content/player/occlusion/maskProviderFactory'
import { i18n } from '../localization/i18n'
import { isLanguage } from '../localization/language'
import { type ILogger, Logger, LoggerSymbol } from '../Logger'
import { ExtensionOptionsService } from '../options/extensionOptions/service'
import { OPTION_STORES, OptionStoreDescriptors } from '../options/optionStores'
import {
  type OptionsUpgrader,
  OptionsUpgraderSymbol,
} from '../options/upgrade/OptionsUpgrader'
import { RpcOptionsUpgrader } from '../options/upgrade/RpcOptionsUpgrader'
import { bindPlatformApis } from '../platform/bindPlatformApis'

const uiContainerModule = new ContainerModule((options) => {
  const { bind } = options
  bindPlatformApis(options)
  bind(OptionStoreDescriptors).toConstantValue(OPTION_STORES)

  bind<IOptionsServiceFactory>(OptionsServiceFactory).toFactory(
    optionsServiceFactory
  )

  bind<IMaskProviderFactory>(MaskProviderFactory).toFactory(
    // e2e uses a deterministic mock mask so specs don't load the real ML segmenter.
    IS_DA_E2E ? mockMaskProviderFactory : maskProviderFactory
  )

  bind<ILogger>(LoggerSymbol).toConstantValue(Logger)

  bind<OptionsUpgrader>(OptionsUpgraderSymbol).to(RpcOptionsUpgrader)
})

export function createUiContainer(): Container {
  const container = new Container({ autobind: true, defaultScope: 'Singleton' })
  container.load(uiContainerModule)
  return container
}

// The standalone page loads the player and the content controller from one
// module graph, so both entrypoints call this against the same container.
const bootstrappedContainers = new WeakSet<Container>()

export function bootstrapUiLanguage(container: Container): void {
  if (bootstrappedContainers.has(container)) {
    return
  }
  bootstrappedContainers.add(container)

  const { options } = container.get(ExtensionOptionsService)
  const applyLanguage = (stored: { lang?: unknown }) => {
    if (isLanguage(stored.lang)) {
      void i18n.changeLanguage(stored.lang)
    }
  }

  // Read without waiting for the upgrade, so the screens shown while it runs
  // or after it fails are in the user's language. A stored value without a
  // valid lang is skipped, and the upgrade's own write arrives as a change.
  options.onChange(applyLanguage)
  options
    .readUnblocked()
    .then(applyLanguage)
    .catch(() => {
      Logger.error(
        'Failed to get language from extension options, fallback to default language'
      )
    })
}

export function requestOptionsUpgrade(container: Container): void {
  container
    .get<OptionsUpgrader>(OptionsUpgraderSymbol)
    .ensureUpgraded()
    .catch((error) => {
      Logger.debug('Options upgrade did not complete', error)
    })
}

export const uiContainer = createUiContainer()
