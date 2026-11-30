import { afterEach, describe, expect, it, vi } from 'vitest'
import { i18n } from '@/common/localization/i18n'
import { describeSaveFailure } from './storeMessages'

vi.unmock('@/common/localization/i18n')

afterEach(async () => {
  await i18n.changeLanguage('en')
})

describe('describeSaveFailure', () => {
  it('says what to remove from a store too large for one synced item', async () => {
    await i18n.changeLanguage('en')

    expect(
      ['providerConfig', 'danmakuOptions', 'extensionOptions'].map((store) => {
        return describeSaveFailure('options.itemTooLarge', store)
      })
    ).toEqual([
      "Could not save Sources. It is too large for the browser's synced storage. Remove some sources or shorten their settings.",
      "Could not save Danmaku Settings. It is too large for the browser's synced storage. Remove some block rules or shorten the custom CSS.",
      "Could not save General settings. It is too large for the browser's synced storage. Remove some of what it holds.",
    ])
  })

  it('only suggests removing sources when the synced storage is full', async () => {
    await i18n.changeLanguage('en')

    expect(describeSaveFailure('options.storeFull', 'mountConfig')).toBe(
      "Could not save Configs. The browser's storage for this extension's settings is full. Remove some sources, configs or block rules to make room."
    )
    expect(describeSaveFailure('options.storeFull', 'searchHistory')).toBe(
      "Could not save Search history. The browser's storage for this extension is full."
    )
  })

  it('gives the same advice in Chinese', async () => {
    await i18n.changeLanguage('zh')

    expect(describeSaveFailure('options.itemTooLarge', 'providerConfig')).toBe(
      '未能保存弹幕源。内容太大，无法放入浏览器的同步存储。请删除部分弹幕源或精简其设置。'
    )
  })
})
