import { LATEST_AI_PROVIDER_CONFIG_VERSION } from '../../../src/common/options/aiProviderConfig/version'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The built-in AI provider has nothing to configure, so its row says so and
 * clicking it does not open an editor. A provider with JSON provider options
 * can be added, and saved again after editing something else. Asserts the row
 * hint, that the provider list stays on screen, the save toasts and the stored
 * options.
 */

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
  const providerOptions = { openaiCompatible: { reasoningEffort: 'low' } }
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
                providerOptions,
              },
            },
          ],
          version: LATEST_AI_PROVIDER_CONFIG_VERSION,
        },
      },
    ],
  })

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
        settings: expect.objectContaining({ providerOptions }),
      }),
    ]),
  })
})
