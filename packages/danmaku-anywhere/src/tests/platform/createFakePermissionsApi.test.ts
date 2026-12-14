import { describe, expect, it } from 'vitest'
import { createFakePermissionsApi } from './createFakePermissionsApi'

describe('createFakePermissionsApi', () => {
  it.each([
    '<all_urls>',
    'https://*/*',
    'https://*.example.com/watch/*',
    'http://localhost:8080/*',
    'file:///*',
  ])('accepts the match pattern %s', async (origin) => {
    await expect(
      createFakePermissionsApi().contains({ origins: [origin] })
    ).resolves.toBe(true)
  })

  it.each([
    'example.com',
    'https://example.com',
    'https://www.*.com/*',
    'chrome://settings/*',
  ])('rejects the malformed pattern %s', async (origin) => {
    await expect(
      createFakePermissionsApi().contains({ origins: [origin] })
    ).rejects.toThrow(origin)
  })
})
