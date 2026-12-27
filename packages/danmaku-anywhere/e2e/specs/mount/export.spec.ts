import type { Download } from '@playwright/test'
import { readFile } from 'fs/promises'
import JSZip from 'jszip'
import { Popup } from '../../pom/Popup'
import { makeExampleEpisode, makeExampleSeason } from '../../setup/exampleSeed'
import { expect, test } from '../../setup/fixtures'
import { applyProfile } from '../../setup/profile'

/**
 * Export actions on the DanmakuTree (/mount), via the season context menu:
 *   - `export`: downloads a `.xml` payload with the `<i>` root + comments.
 *   - `exportBackup`: downloads a `.json` payload with title + commentCount.
 *
 * Exporting several episodes downloads a zip. Local danmaku keep the folders of
 * their titles, episodes that would share a file name are all kept, and no
 * entry points outside the zip.
 */

async function zipEntryNames(download: Download) {
  const zip = await JSZip.loadAsync(await readFile(await download.path()))
  return (
    Object.values(zip.files)
      .filter((file) => !file.dir)
      // JSZip resolves ".." segments on load and keeps the stored name here.
      .map((file) => file.unsafeOriginalName ?? file.name)
      .sort()
  )
}

function makeEpisode(seasonId: number) {
  return makeExampleEpisode(seasonId, {
    comments: [
      { p: '0.00,1,25,16777215,0,0,0,0', m: 'hello' },
      { p: '1.00,1,25,16777215,0,0,0,0', m: 'world' },
    ],
  })
}

test('mount tree: season export downloads an XML payload', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  await da.episode.add(makeEpisode(season.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)

  // Arm before the click. Wider timeout: RPC + serialize + programmatic
  // <a download> click is slow on CI.
  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 })
  await popup.mount.openItemMenu(seasonItem, 'export')
  const download = await downloadPromise

  expect(download.suggestedFilename()).toMatch(/\.xml$/i)

  const path = await download.path()
  const content = await readFile(path, 'utf-8')

  expect(content).toContain('<i>')
  expect(content).toContain('</i>')
  expect(content).toContain('hello')
  expect(content).toContain('world')
})

test('mount tree: season exportBackup downloads a JSON payload', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  const ep = await da.episode.add(makeEpisode(season.id))

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)

  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 })
  await popup.mount.openItemMenu(seasonItem, 'exportBackup')
  const download = await downloadPromise

  expect(download.suggestedFilename()).toMatch(/\.json$/i)

  const path = await download.path()
  const content = await readFile(path, 'utf-8')

  const parsed = JSON.parse(content) as {
    title?: string
    commentCount?: number
    comments?: unknown[]
  }
  expect(parsed.title).toBe(ep.title)
  expect(parsed.commentCount).toBe(2)
  expect(Array.isArray(parsed.comments)).toBe(true)
  expect(parsed.comments).toHaveLength(2)
})

test('mount tree: local danmaku export keeps folders in the zip', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})
  for (const folder of ['Show A/S1', 'Show B']) {
    await da.episode.addCustom({
      title: `${folder}/01`,
      comments: [{ p: '1,1,16777215', m: folder }],
      commentCount: 1,
      schemaVersion: 4,
    })
  }

  const popup = await Popup.open(page, extensionId, '/mount')
  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 })
  await popup.mount.openItemMenu(
    popup.mount.treeItem('season-custom'),
    'export'
  )
  const download = await downloadPromise

  expect(await zipEntryNames(download)).toEqual([
    'custom/Show A/S1/01.xml',
    'custom/Show B/01.xml',
  ])
})

test('mount tree: local danmaku export keeps every file inside the zip', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {})
  for (const title of ['01', '/01', '../../02']) {
    await da.episode.addCustom({
      title,
      comments: [{ p: '1,1,16777215', m: title }],
      commentCount: 1,
      schemaVersion: 4,
    })
  }

  const popup = await Popup.open(page, extensionId, '/mount')
  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 })
  await popup.mount.openItemMenu(
    popup.mount.treeItem('season-custom'),
    'export'
  )

  expect(await zipEntryNames(await downloadPromise)).toEqual([
    'custom/01 (2).xml',
    'custom/01.xml',
    'custom/02.xml',
  ])
})

test('mount tree: season export keeps episodes with the same title', async ({
  context,
  page,
  extensionId,
  da,
}) => {
  await applyProfile(context, da, {
    providers: { example: { enabled: true } },
  })

  const season = await da.season.add(makeExampleSeason())
  for (const indexedId of ['same-title-1', 'same-title-2']) {
    await da.episode.add({
      ...makeEpisode(season.id),
      title: 'Special',
      indexedId,
    })
  }

  const popup = await Popup.open(page, extensionId, '/mount')
  const seasonItem = await popup.mount.waitForSeason(season.id)
  const downloadPromise = page.waitForEvent('download', { timeout: 20_000 })
  await popup.mount.openItemMenu(seasonItem, 'export')

  const names = await zipEntryNames(await downloadPromise)
  expect(names.map((name) => name.split('/').at(-1))).toEqual([
    'Special (2).xml',
    'Special.xml',
  ])
})
