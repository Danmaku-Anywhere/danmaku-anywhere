import type { Route } from '@playwright/test'
import {
  exampleSourceFixtures,
  mockExampleSource,
} from '../../network/exampleSource'
import { IntegrationPage } from '../../pom/IntegrationPage'
import { Toast } from '../../pom/Toast'
import { expect, test } from '../../setup/fixtures'
import { uiTextPart, uiTextStart } from '../../setup/i18n'
import {
  buildFixtureIntegrationPolicy,
  FIXTURE_EPISODE_TITLE,
  seedXPathIntegration,
} from '../../setup/integration'
import { applyProfile } from '../../setup/profile'

/**
 * Automatic matching with two enabled sources. When the first answers 429 the
 * second one's danmaku mounts, the toast names it and says why the first was
 * skipped, and the first gets no request for the next episode either. When
 * neither has the show, one toast gives the reason for each source.
 */

const ORIGIN = 'https://da-test.invalid'
const NATIVE_URL = `${ORIGIN}/native/`
const MOUNT_PATTERN = `${ORIGIN}/*`
const FIRST_SOURCE_URL = /\/ddp\/api\/v2\//

const FIRST = uiTextPart('danmaku.type.danDanPlay')
const SECOND = 'Example Video'

const MOUNTED_FROM_SECOND = uiTextStart('danmaku.alert.mountedFrom', {
  name: /.+/,
  count: /\d+/,
  source: SECOND,
})
const FIRST_IS_BUSY = uiTextPart('integration.attempt.busyUntil', {
  source: FIRST,
  time: /.+/,
})

function searchResults(title: string) {
  return {
    shows: [{ id: 'show-1', title, type: 'Animation', episodeCount: 12 }],
  }
}

test('a busy first source gives way to the next one', async ({
  context,
  page,
  da,
}) => {
  let firstSourceRequests = 0
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true }, example: { enabled: true } },
    network: [
      {
        pattern: FIRST_SOURCE_URL,
        respond: (route: Route) => {
          firstSourceRequests += 1
          return route.fulfill({
            status: 429,
            headers: { 'Retry-After': '600' },
            body: 'slow down',
          })
        },
      },
      mockExampleSource(
        exampleSourceFixtures({ search: searchResults(FIXTURE_EPISODE_TITLE) })
      ),
    ],
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')

  const toast = new Toast(page)
  await toast.expectSuccess(MOUNTED_FROM_SECOND, { timeout: 15_000 })
  await toast.expectSuccess(FIRST_IS_BUSY)
  expect(firstSourceRequests).toBe(1)

  await integrationPage.setEpisodeText('Episode 2')

  await toast.expectSuccess(/The Lighthouse/, { timeout: 15_000 })
  await toast.expectSuccess(MOUNTED_FROM_SECOND)
  expect(firstSourceRequests).toBe(1)
})

test('when no source has the show, one toast says why for each', async ({
  context,
  page,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { dandanplay: { enabled: true }, example: { enabled: true } },
    network: [
      {
        pattern: FIRST_SOURCE_URL,
        respond: (route) => route.fulfill({ status: 503, body: 'down' }),
      },
      mockExampleSource(
        exampleSourceFixtures({
          search: searchResults(`${FIXTURE_EPISODE_TITLE}: Another Story`),
        })
      ),
    ],
  })
  await seedXPathIntegration(da, {
    patterns: [MOUNT_PATTERN],
    policy: buildFixtureIntegrationPolicy(),
  })
  await da.mount.waitForRegistration(MOUNT_PATTERN, 5_000)

  const integrationPage = new IntegrationPage(page)
  await page.bringToFront()
  await integrationPage.open(NATIVE_URL, 'native-video.html')

  const toast = new Toast(page)
  await toast.expectError(
    uiTextPart('integration.alert.sourceUnreachable', { source: FIRST }),
    { timeout: 15_000 }
  )
  await toast.expectError(
    uiTextPart('integration.attempt.noMatch', { source: SECOND })
  )
  expect(await toast.bySeverity('error').count()).toBe(1)
})
