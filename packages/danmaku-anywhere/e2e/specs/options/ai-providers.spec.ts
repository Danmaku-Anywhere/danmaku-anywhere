import type { BrowserContext } from '@playwright/test'
import { LATEST_AI_PROVIDER_CONFIG_VERSION } from '../../../src/common/options/aiProviderConfig/version'
import { Popup } from '../../pom/Popup'
import type { DaClient } from '../../setup/daClient'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The built-in AI provider has nothing to configure, so its row says so and
 * clicking it does not open an editor. A provider with JSON provider options
 * can be added, and saved again after editing something else. An option that is
 * not valid JSON blocks Save until it is fixed, and so does a new option that
 * has no value yet. Saving with an unnamed option opens a collapsed Advanced
 * section. Asserts the row hint, that the provider list stays on screen, the
 * error on the option, the focused field, the save toasts and the stored
 * options.
 */

const PROVIDER_OPTIONS = { openaiCompatible: { reasoningEffort: 'low' } }

async function seedLocalModel(context: BrowserContext, da: DaClient) {
  await applyProfile(context, da, {
    rawStorage: [
      {
        area: 'sync',
        key: 'aiProviderConfig',
        value: {
          data: [
            {
              id: 'local-model',
              isBuiltIn: false,
              name: 'Local model',
              enabled: true,
              provider: 'openai-compatible',
              settings: {
                baseUrl: 'http://llm.invalid/v1',
                model: 'test-model',
                providerOptions: PROVIDER_OPTIONS,
              },
            },
          ],
          version: LATEST_AI_PROVIDER_CONFIG_VERSION,
        },
      },
    ],
  })
}

test('the built-in AI provider row is not editable', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  await Popup.open(page, extensionId, '/ai-providers')
  const row = page.getByText(uiText('ai.builtInName'))
  await expect(row).toBeVisible()

  await row.click()

  await expect(page.getByText(uiText('ai.editProvider'))).toBeHidden()
  await expect(row).toBeVisible()
  await expect(page.getByText(uiTextPart('ai.builtInHint'))).toBeVisible()
})

test('adds a provider with JSON provider options', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  const popup = await Popup.open(page, extensionId, '/ai-providers')
  await page.getByRole('button', { name: uiText('common.add') }).click()
  await page.locator('input[name="name"]').fill('Local model')
  await page
    .locator('input[name="settings.baseUrl"]')
    .fill('http://llm.invalid/v1')
  await page.locator('input[name="settings.model"]').fill('test-model')
  await page.getByText(uiText('common.advanced')).click()
  await page
    .getByRole('button', { name: uiText('common.add') })
    .last()
    .click()
  await page
    .getByLabel(uiTextPart('common.key'))
    .last()
    .fill('openaiCompatible')
  await page
    .getByLabel(uiTextPart('common.valueJson'))
    .last()
    .fill('{"reasoningEffort":"low"}')
  await page.getByRole('button', { name: uiText('common.save') }).click()

  await popup.toast.expectSuccess(uiText('common.created'))
  await expect(page.getByText('Local model')).toBeVisible()
})

test('saves a provider whose provider options were not touched', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedLocalModel(context, da)

  const popup = await Popup.open(page, extensionId, '/ai-providers')
  await page.getByText('Local model').click()
  await page.locator('input[name="name"]').fill('Renamed model')
  await page.getByRole('button', { name: uiText('common.save') }).click()

  await popup.toast.expectSuccess(uiText('common.updated'))
  await expect(page.getByText('Renamed model')).toBeVisible()
  const stored = await da.storage.get('sync', 'aiProviderConfig')
  expect(stored).toMatchObject({
    data: expect.arrayContaining([
      expect.objectContaining({
        name: 'Renamed model',
        settings: expect.objectContaining({
          providerOptions: PROVIDER_OPTIONS,
        }),
      }),
    ]),
  })
})

test('a provider option with invalid JSON blocks saving until it is fixed', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedLocalModel(context, da)

  const popup = await Popup.open(page, extensionId, '/ai-providers')
  await page.getByText('Local model').click()
  await page.getByText(uiText('common.advanced')).click()
  const option = page.getByLabel(uiTextPart('common.valueJson'))
  const save = page.getByRole('button', { name: uiText('common.save') })
  const error = page.getByText(uiText('providers.editor.manifest.invalidJson'))
  await expect(save).toBeEnabled()

  for (const text of ['{"reasoningEffort":', '']) {
    await option.fill(text)
    await expect(error).toBeVisible()
    await expect(save).toBeDisabled()
  }

  await option.fill('{"reasoningEffort":"high"}')
  await expect(error).toBeHidden()
  await save.click()

  await popup.toast.expectSuccess(uiText('common.updated'))
  const stored = await da.storage.get('sync', 'aiProviderConfig')
  expect(stored).toMatchObject({
    data: expect.arrayContaining([
      expect.objectContaining({
        settings: expect.objectContaining({
          providerOptions: { openaiCompatible: { reasoningEffort: 'high' } },
        }),
      }),
    ]),
  })
})

test('a new provider option without a value says why saving is blocked', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedLocalModel(context, da)

  await Popup.open(page, extensionId, '/ai-providers')
  await page.getByText('Local model').click()
  await page.getByText(uiText('common.advanced')).click()
  await page
    .getByRole('button', { name: uiText('common.add') })
    .last()
    .click()
  const save = page.getByRole('button', { name: uiText('common.save') })
  const error = page.getByText(uiText('providers.editor.manifest.invalidJson'))
  await expect(error).toBeHidden()

  await page.getByLabel(uiTextPart('common.key')).last().fill('vendor')
  await expect(error).toBeVisible()
  await expect(save).toBeDisabled()

  await page.getByLabel(uiTextPart('common.valueJson')).last().fill('{}')
  await expect(error).toBeHidden()
  await expect(save).toBeEnabled()
})

test('saving opens the advanced section when a field in it is missing', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await seedLocalModel(context, da)

  await Popup.open(page, extensionId, '/ai-providers')
  await page.getByText('Local model').click()
  const advanced = page.getByText(uiText('common.advanced'))
  await advanced.click()
  await page
    .getByRole('button', { name: uiText('common.add') })
    .last()
    .click()
  const key = page.getByLabel(uiTextPart('common.key')).last()
  await expect(key).toBeVisible()
  await advanced.click()
  await expect(key).toBeHidden()

  await page.getByRole('button', { name: uiText('common.save') }).click()

  await expect(key).toBeVisible()
  await expect(key).toBeFocused()
})
