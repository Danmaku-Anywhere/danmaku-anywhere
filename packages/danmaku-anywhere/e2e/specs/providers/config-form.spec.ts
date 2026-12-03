import type { ProviderConfig } from '../../../src/common/options/providerConfig/schema'
import { mockLoginProbes } from '../../network/loginProbes'
import { Popup } from '../../pom/Popup'
import { expect, test } from '../../setup/fixtures'
import { uiText, uiTextPart } from '../../setup/i18n'
import { applyProfile } from '../../setup/profile'

/**
 * The provider config editor renders configSchema fields in English and zh,
 * enforces their constraints, and saves configValues. Built-in DanDanPlay hides
 * its server fields; only custom sources get the local-network toggle, off by
 * default, and saving it on or off persists. A manifest that fails to load
 * shows an error with retry.
 */

const customDdp: ProviderConfig = {
  id: 'custom-ddp-form',
  manifestId: 'dandanplay',
  name: 'My DDP Server',
  enabled: true,
  configValues: {
    baseUrl: '',
    auth: { enabled: false, headers: [] },
  },
}

test('renders configSchema fields and saves a custom DanDanPlay server', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, { customProviders: [customDdp] })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit('My DDP Server')

  await popup.providers.expectFieldVisible('baseUrl')
  await popup.providers.expectFieldVisible('chConvert')

  await popup.providers.fillField('baseUrl', 'https://compat.example.invalid')
  await popup.providers.selectOption('chConvert', 2)
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = await da.providerConfig.get('custom-ddp-form')
  expect(saved?.configValues.baseUrl).toBe('https://compat.example.invalid')
  expect(saved?.configValues.chConvert).toBe(2)
})

test('enforces the schema required constraint on auth headers', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    customProviders: [
      {
        ...customDdp,
        configValues: {
          ...customDdp.configValues,
          baseUrl: 'https://compat.example.invalid',
        },
      },
    ],
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit('My DDP Server')

  await popup.providers.addArrayItem()
  await popup.providers.save()

  await expect(
    popup.providers.schemaInput('auth.headers.0.key')
  ).toHaveAttribute('aria-invalid', 'true')

  await popup.providers.fillField('auth.headers.0.key', 'X-Token')
  await popup.providers.fillField('auth.headers.0.value', 'secret')
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = await da.providerConfig.get('custom-ddp-form')
  expect(saved?.configValues.auth).toMatchObject({
    headers: [{ key: 'X-Token', value: 'secret' }],
  })
})

test('edits the built-in Bilibili provider via the generic form', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { bilibili: { enabled: true } },
    network: mockLoginProbes(),
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit(/Bilibili|B站/)

  await popup.providers.expectFieldVisible('danmakuFormat')
  await expect(popup.providers.nameField()).toBeEnabled()
  await expect(page.getByText(BUILTIN_SERVER_NOTE)).toHaveCount(0)

  await popup.providers.nameField().fill('Bilibili Custom')
  await popup.providers.selectOption('danmakuFormat', 'protobuf')
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = await da.providerConfig.get('bilibili')
  expect(saved?.name).toBe('Bilibili Custom')
  expect(saved?.configValues.danmakuFormat).toBe('protobuf')
})

const BUILTIN_SERVER_NOTE = uiTextPart('providers.editor.builtinServerLocked')
const BUILTIN_ROW = new RegExp(
  `\\((?:${uiTextPart('providers.installed.builtIn').source})\\)`
)

test('hides the server and credential fields of the built-in DanDanPlay', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit(BUILTIN_ROW)

  await popup.providers.expectFieldVisible('chConvert')
  await expect(page.getByText(BUILTIN_SERVER_NOTE)).toBeVisible()
  for (const hidden of ['baseUrl', 'appId', 'appSecret', 'auth']) {
    await expect(popup.providers.schemaField(hidden)).toHaveCount(0)
  }
  await expect(popup.providers.localOriginsToggle()).toHaveCount(0)
})

test('the built-in DanDanPlay editor does not scroll sideways', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true } },
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit(BUILTIN_ROW)
  await expect(page.getByText(BUILTIN_SERVER_NOTE)).toBeVisible()

  const sidewaysScrollers = await page.evaluate(() => {
    return [...document.querySelectorAll('body *')].filter((el) => {
      const { overflowX } = getComputedStyle(el)
      const scrolls = overflowX === 'auto' || overflowX === 'scroll'
      return scrolls && el.scrollWidth > el.clientWidth + 1
    }).length
  })
  expect(sidewaysScrollers).toBe(0)
})

test('a custom source opts into local network servers per config', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    customProviders: [
      {
        ...customDdp,
        configValues: {
          ...customDdp.configValues,
          baseUrl: 'http://192.168.1.10:8080',
        },
      },
    ],
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit('My DDP Server')

  await expect(popup.providers.localOriginsToggle()).not.toBeChecked()
  await popup.providers.localOriginsToggle().check()
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = await da.providerConfig.get('custom-ddp-form')
  expect(saved?.allowLocalOrigins).toBe(true)
})

test('a custom source turns local network servers back off', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    customProviders: [
      {
        ...customDdp,
        configValues: {
          ...customDdp.configValues,
          baseUrl: 'http://192.168.1.10:8080',
        },
        allowLocalOrigins: true,
      },
    ],
  })

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.edit('My DDP Server')

  await expect(popup.providers.localOriginsToggle()).toBeChecked()
  await popup.providers.localOriginsToggle().uncheck()
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = await da.providerConfig.get('custom-ddp-form')
  expect(saved?.allowLocalOrigins).toBe(false)
})

const labelledManifest = {
  apiVersion: 1,
  id: 'user:labelled-source',
  name: 'Labelled Source',
  version: '1.0.0',
  hosts: ['example.com'],
  configSchema: {
    type: 'object',
    properties: {
      convert: {
        type: 'integer',
        title: 'Conversion',
        enum: [0, 1, 2],
        oneOf: [
          { const: 0, title: 'No conversion' },
          { const: 1, title: 'To simplified' },
          { const: 2, title: 'To traditional' },
        ],
        default: 0,
      },
    },
  },
  locales: {
    'zh-CN': {
      'configSchema.properties.convert.title': '转换',
      'configSchema.properties.convert.oneOf.2.title': '转为繁体',
    },
  },
}

test('lists labelled enum options by their titles', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.authorManifest()
  await popup.providers.setManifestJson(JSON.stringify(labelledManifest))
  await expect(popup.providers.manifestValid()).toBeVisible()
  await popup.providers.save()
  await popup.toast.expectSuccess(uiTextPart('providers.editor.manifest.saved'))

  await popup.providers.edit('Labelled Source')
  await expect(popup.providers.schemaSelect('convert')).toHaveText(
    'No conversion'
  )
  await popup.providers.selectOptionByName(
    'convert',
    /^(To traditional|转为繁体)$/
  )
  await popup.providers.save()
  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = (await da.providerConfig.list()).find(
    (config) => config.manifestId === 'user:labelled-source'
  )
  expect(saved?.configValues.convert).toBe(2)
})

// Authored through the manifest editor because no bundled manifest carries
// constraint keywords. Required fields are avoided: the editor rejects
// required-without-default manifests at save.
const constrainedManifest = {
  apiVersion: 1,
  id: 'user:constrained-source',
  name: 'Constrained Source',
  version: '1.0.0',
  hosts: ['example.com'],
  identityFields: ['baseUrl'],
  configSchema: {
    type: 'object',
    properties: {
      baseUrl: { type: 'string', format: 'uri', title: 'Base URL' },
      limit: {
        type: 'integer',
        title: 'Limit',
        minimum: 1,
        maximum: 100,
        default: 10,
      },
    },
  },
}

test('enforces configSchema constraints before saving config values', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})

  const popup = await Popup.open(page, extensionId, '/providers')
  await popup.providers.authorManifest()
  await popup.providers.setManifestJson(JSON.stringify(constrainedManifest))
  await expect(popup.providers.manifestValid()).toBeVisible()
  await popup.providers.save()
  await popup.toast.expectSuccess(uiTextPart('providers.editor.manifest.saved'))

  await popup.providers.edit('Constrained Source')
  await popup.providers.fillField('baseUrl', 'not a url')
  await popup.providers.fillField('limit', '0')
  await popup.providers.save()

  await expect(
    page.getByText(uiTextPart('providers.editor.validation.url'))
  ).toBeVisible()
  await expect(
    page.getByText(
      uiTextPart('providers.editor.validation.minimum', { min: 1 })
    )
  ).toBeVisible()

  const blocked = (await da.providerConfig.list()).find(
    (config) => config.manifestId === 'user:constrained-source'
  )
  expect(blocked?.configValues.baseUrl).toBe('')
  expect(blocked?.configValues.limit).toBe(10)

  await popup.providers.fillField(
    'baseUrl',
    'https://constrained.example.invalid'
  )
  await popup.providers.fillField('limit', '50')
  await popup.providers.save()

  await popup.toast.expectSuccess(uiTextPart('providers.alert.updated'))

  const saved = (await da.providerConfig.list()).find(
    (config) => config.manifestId === 'user:constrained-source'
  )
  expect(saved?.configValues).toMatchObject({
    baseUrl: 'https://constrained.example.invalid',
    limit: 50,
  })
})

const orphanedProvider: ProviderConfig = {
  id: 'orphaned-source',
  manifestId: 'manifest-that-failed-to-load',
  name: 'Orphaned Source',
  enabled: true,
  configValues: {
    baseUrl: 'https://orphaned.example.invalid',
    auth: { enabled: false, headers: [] },
  },
}

test.describe('manifest spec load failure', () => {
  // Editing a provider whose manifest is unregistered rejects the spec RPC; the
  // service worker logs that rejection.
  test.use({
    expectedConsoleErrors: [
      /\[RpcManager\] Error in RPC handler.*no manifest registered/,
    ],
  })

  test('shows an error with retry instead of a stripped form', async ({
    context,
    page,
    extensionId,
    da,
  }) => {
    await applyProfile(context, da, { customProviders: [orphanedProvider] })

    const popup = await Popup.open(page, extensionId, '/providers')
    await popup.providers.edit('Orphaned Source')

    await expect(
      page.getByText(uiTextPart('providers.editor.specError'))
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: uiText('common.retry') })
    ).toBeVisible()

    await expect(popup.providers.nameField()).toBeHidden()
    await expect(popup.providers.saveButton()).toBeHidden()
  })
})
