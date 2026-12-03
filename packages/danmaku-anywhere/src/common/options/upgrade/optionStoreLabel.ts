import { i18n } from '@/common/localization/i18n'

// Takes a store's storage key or its backup name, which differ only for the
// integration policies.
export function optionStoreLabel(store: string): string {
  switch (store) {
    case 'extensionOptions':
      return i18n.t(
        'optionsPage.backup.store.extensionOptions',
        'General settings'
      )
    case 'danmakuOptions':
      return i18n.t('tabs.style', 'Danmaku Settings')
    case 'mountConfig':
      return i18n.t('configPage.name', 'Sites')
    case 'providerConfig':
      return i18n.t('tabs.providers', 'Sources')
    case 'aiProviderConfig':
      return i18n.t('tabs.aiProviders', 'AI Providers')
    case 'integrationPolicy':
    case 'xpathPolicy':
      return i18n.t('integrationPolicyPage.name', 'Automation')
    case 'localMatchingRule':
      return i18n.t(
        'optionsPage.backup.store.localMatchingRule',
        'Naming rules'
      )
    case 'searchHistory':
      return i18n.t('optionsPage.backup.store.searchHistory', 'Search history')
    case 'userAuth':
      return i18n.t('optionsPage.backup.store.userAuth', 'Sign-in')
    default:
      return store
  }
}
