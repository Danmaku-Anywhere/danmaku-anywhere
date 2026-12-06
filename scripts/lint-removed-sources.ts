import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const PATTERNS: RegExp[] = [
  /api\.bilibili\.com/i,
  /comment\.bilibili\.com/i,
  /(?<![A-Za-z])[wW]bi(?![a-z])/,
  /w_rid/,
  /mixin_key/i,
  /DmSeg/,
]

const ALLOWED_FILES = new Set(['scripts/lint-removed-sources.ts'])

const files = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' })
  .split('\0')
  .filter((file) => file && !ALLOWED_FILES.has(file))

const hits: string[] = []
for (const file of files) {
  let text: string
  try {
    text = readFileSync(file, 'utf8')
  } catch {
    continue
  }
  if (text.includes('\0')) {
    continue
  }
  text.split('\n').forEach((line, index) => {
    for (const pattern of PATTERNS) {
      if (pattern.test(line)) {
        hits.push(`${file}:${index + 1}: matches ${pattern}`)
      }
    }
  })
}

if (hits.length > 0) {
  console.error(
    'Found code for a removed source. Remove it, or add the file to ALLOWED_FILES in scripts/lint-removed-sources.ts if it is a deliberate keeper:'
  )
  for (const hit of hits) {
    console.error(`  ${hit}`)
  }
  process.exit(1)
}
console.log('[lint-removed-sources] ok')
