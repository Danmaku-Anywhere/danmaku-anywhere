#!/usr/bin/env node

// Writes e2e/fixtures/migration/danmaku.zip, a v1.5.0 danmaku export with
// generated content. The migration specs depend on the provider tags, the
// providerConfigId of each season and the ids below, so change them together.
//
// Usage:
//   node scripts/generate-migration-danmaku.mjs

import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import JSZip from 'jszip'

const OUT_PATH = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
  'e2e',
  'fixtures',
  'migration',
  'danmaku.zip'
)

const EXPORTED_AT = Date.UTC(2026, 0, 1)
const COLORS = [16777215, 16711680, 255, 65280]

function comments(count, { withCid = false } = {}) {
  return Array.from({ length: count }, (_, i) => {
    const time = ((i * 7.5) % 1440).toFixed(2)
    const mode = [1, 4, 5][i % 3]
    const color = COLORS[i % COLORS.length]
    const m = `comment ${i + 1}`
    if (withCid) {
      return { cid: 100000 + i, p: `${time},${mode},${color},user${i % 50}`, m }
    }
    return { p: `${time},${mode},${color}`, m }
  })
}

function season(fields) {
  return {
    schemaVersion: 1,
    timeUpdated: EXPORTED_AT,
    version: 1,
    ...fields,
  }
}

function episode(fields, episodeComments) {
  return {
    ...fields,
    schemaVersion: 4,
    lastChecked: EXPORTED_AT,
    comments: episodeComments,
    commentCount: episodeComments.length,
    timeUpdated: EXPORTED_AT,
    version: 1,
  }
}

// Images point at example.com rather than an `.invalid` host: v1.5.0's library
// page fails with "Failed to fetch" when a poster host does not resolve.
const ENTRIES = {
  'bilibili/0.json': episode(
    {
      provider: 'Bilibili',
      title: 'Episode 5',
      alternativeTitle: ['Episode 5', 'Example Show Episode 5'],
      imageUrl: 'https://example.com/images/bilibili-ep-5.jpg',
      externalLink: 'https://example.com/videos/play/5',
      providerIds: { cid: 1005, aid: 1 },
      indexedId: '1005',
      seasonId: 1402,
      id: 234,
      season: season({
        provider: 'Bilibili',
        providerConfigId: 'builtin:bilibili',
        title: 'Example Show',
        type: '番剧',
        imageUrl: 'https://example.com/images/bilibili-show.jpg',
        providerIds: { seasonId: 101 },
        indexedId: '101',
        year: 2016,
        episodeCount: 12,
        id: 1402,
      }),
    },
    comments(20)
  ),
  'custom/1.json': {
    provider: 'Custom',
    title: 'Example Custom Danmaku.xml',
    schemaVersion: 4,
    comments: comments(5000),
    commentCount: 5000,
    timeUpdated: EXPORTED_AT,
    version: 1,
    id: 314,
  },
  // Exported from the built-in DanDanPlay source.
  'dandanplay/2.json': episode(
    {
      provider: 'DanDanPlay',
      episodeNumber: 12,
      title: 'Episode 12',
      providerIds: { episodeId: 90010012 },
      indexedId: '90010012',
      seasonId: 277,
      id: 206,
      season: season({
        provider: 'DanDanPlay',
        providerConfigId: 'builtin:dandanplay',
        title: 'Example Series',
        type: 'tvseries',
        imageUrl: 'https://example.com/images/ddp-9001.jpg',
        providerIds: { animeId: 9001, bangumiId: '9001' },
        indexedId: '9001',
        year: 2001,
        episodeCount: 26,
        id: 277,
      }),
    },
    comments(1, { withCid: true })
  ),
  // Exported from the self-hosted DanDanPlay server in backup.json.gz.
  'dandanplay/3.json': episode(
    {
      provider: 'DanDanPlay',
      episodeNumber: 2,
      title: 'Episode 2',
      providerIds: { episodeId: 90020002 },
      indexedId: '90020002',
      seasonId: 1323,
      id: 218,
      season: season({
        provider: 'DanDanPlay',
        providerConfigId: 'd9d068cc-d7a5-4277-990b-73b28f7637f8',
        title: 'Example Self Hosted Series',
        type: 'tvseries',
        imageUrl: 'https://example.com/images/ddp-9002.jpg',
        providerIds: { animeId: 9002, bangumiId: '9002' },
        indexedId: '9002',
        year: 2024,
        episodeCount: 13,
        id: 1323,
      }),
    },
    comments(574, { withCid: true })
  ),
  // The large entry, so the import handles an episode with many comments.
  'tencent/4.json': episode(
    {
      provider: 'Tencent',
      title: 'Example Drama Episode 1',
      alternativeTitle: ['1', 'Example Drama_01'],
      imageUrl: 'https://example.com/images/tencent-ep-1.jpg',
      providerIds: { vid: 'example0001' },
      indexedId: 'example0001',
      seasonId: 60,
      id: 209,
      season: season({
        provider: 'Tencent',
        providerConfigId: 'builtin:tencent',
        title: 'Example Drama',
        type: '3',
        imageUrl: 'https://example.com/images/tencent-show.jpg',
        providerIds: { cid: 'examplecover01' },
        indexedId: 'examplecover01',
        year: 2015,
        episodeCount: 12,
        id: 60,
      }),
    },
    comments(20000)
  ),
}

const zip = new JSZip()
const date = new Date(EXPORTED_AT)
for (const [name, entry] of Object.entries(ENTRIES)) {
  zip.file(path.posix.dirname(name), null, { dir: true, date })
  zip.file(name, `${JSON.stringify(entry, null, 2)}\n`, {
    date,
    createFolders: false,
  })
}
const out = await zip.generateAsync({
  type: 'nodebuffer',
  compression: 'DEFLATE',
})
await fs.writeFile(OUT_PATH, out)
console.log(`Wrote ${OUT_PATH} (${out.length} bytes)`)
