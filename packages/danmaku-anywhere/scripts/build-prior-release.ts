import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Builds each migration baseline from its git tag into
// .e2e-cache/prior-builds/<version>/, where ensurePriorRelease picks it up.
// The output stays on this machine (or in the CI cache); it is never uploaded.

const EXTENSION_ROOT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '..'
)
const REPO_ROOT = path.join(EXTENSION_ROOT, '..', '..')

const config = JSON.parse(
  fs.readFileSync(
    path.join(EXTENSION_ROOT, 'e2e', 'migration.config.json'),
    'utf8'
  )
) as { repo: string; baselines: string[] }

const RELEASE_ENV = {
  VITE_PROXY_URL: 'https://api.danmaku.weeblify.app',
  VITE_PROXY_ORIGIN: 'https://danmaku.weeblify.app',
}

function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv = process.env
): void {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit' })
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(' ')} exited with ${result.status ?? result.signal}`
    )
  }
}

function hasTag(tag: string): boolean {
  const result = spawnSync(
    'git',
    ['rev-parse', '--verify', '--quiet', `refs/tags/${tag}`],
    { cwd: REPO_ROOT }
  )
  return result.status === 0
}

function releaseBuildEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...RELEASE_ENV }
  delete env.VITE_DA_ENV
  return env
}

function buildPriorRelease(tag: string): void {
  if (!config.baselines.includes(tag)) {
    throw new Error(
      `${tag} is not listed in e2e/migration.config.json baselines.`
    )
  }
  const outDir = path.join(
    EXTENSION_ROOT,
    '.e2e-cache',
    'prior-builds',
    tag.replace(/^v/, '')
  )

  if (fs.existsSync(path.join(outDir, 'manifest.json'))) {
    console.log(`[prior-release] ${tag} already built at ${outDir}`)
    return
  }

  if (!hasTag(tag)) {
    run(
      'git',
      [
        'fetch',
        '--depth=1',
        '--no-tags',
        `https://github.com/${config.repo}.git`,
        `refs/tags/${tag}:refs/tags/${tag}`,
      ],
      REPO_ROOT
    )
  }

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'da-prior-'))
  try {
    const tarPath = path.join(workDir, 'source.tar')
    const srcDir = path.join(workDir, 'source')
    fs.mkdirSync(srcDir)
    run('git', ['archive', '--format=tar', '-o', tarPath, tag], REPO_ROOT)
    run('tar', ['-xf', tarPath, '-C', srcDir], workDir)

    run('pnpm', ['install', '--frozen-lockfile', '--ignore-scripts'], srcDir)
    run('pnpm', ['build:packages'], srcDir)
    const extensionDir = path.join(srcDir, 'packages', 'danmaku-anywhere')
    run('pnpm', ['run', 'build'], extensionDir, releaseBuildEnv())

    const stagingDir = `${outDir}.staging-${process.pid}`
    fs.mkdirSync(path.dirname(outDir), { recursive: true })
    fs.cpSync(path.join(extensionDir, 'build'), stagingDir, { recursive: true })
    fs.renameSync(stagingDir, outDir)
    console.log(`[prior-release] built ${tag} into ${outDir}`)
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true })
  }
}

const tags = process.argv[2] ? [process.argv[2]] : config.baselines
for (const tag of tags) {
  buildPriorRelease(tag)
}
