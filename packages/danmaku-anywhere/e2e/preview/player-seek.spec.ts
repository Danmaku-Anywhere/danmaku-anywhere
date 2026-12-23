import { expect, test } from '@playwright/test'

/**
 * Seeks on the preview's second episode while the clips are served the way
 * Cloudflare serves them: whole, with no support for range requests.
 *
 * Asserts that the player's clock stays at the chosen time instead of jumping
 * back to the start.
 */

test('seeking after an episode change keeps the chosen time', async ({
  page,
}) => {
  await page.route('**/*.webm', async (route) => {
    const headers = { ...route.request().headers() }
    delete headers.range
    const response = await route.fetch({ headers })
    await route.fulfill({
      status: 200,
      contentType: 'video/webm',
      body: await response.body(),
    })
  })

  const video = page.locator('.ms-player video')
  const clock = page.locator('.ms-time')

  await page.goto('/')
  await expect(video).toHaveAttribute('src', /#freelancer-1-1$/)
  await expect(clock).toHaveText(/^0:0[1-9] /)
  await page.locator('.ms-watch-actions .ms-cta').click()
  await expect(video).toHaveAttribute('src', /#freelancer-1-2$/)
  await expect(clock).toHaveText(/^0:0[1-9] /)

  await page.locator('.ms-seek').fill('44')

  await expect(clock).toHaveText(/^0:4[6-9] /)
})
