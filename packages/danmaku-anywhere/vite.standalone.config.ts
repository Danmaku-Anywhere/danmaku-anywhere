/// <reference types="vitest" />
import path from 'node:path'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { getBuildContext } from './scripts/get-build-context'
import { dropOcclusionRuntimes } from './scripts/vendor-runtime-assets'

const { browser, appVersion, gitBranch } = getBuildContext()

const port = 3052

// The background registers content scripts by the bundled path that
// @crxjs/vite-plugin returns for `?script` imports. The standalone page loads
// those scripts itself, so the path only needs to be a string.
function contentScriptPaths(): Plugin {
  const prefix = '\0standalone-script:'
  return {
    name: 'da:standalone-script-paths',
    enforce: 'pre',
    resolveId(id) {
      if (id.endsWith('?script')) {
        return `${prefix}${id.slice(0, -'?script'.length)}`
      }
    },
    load(id) {
      if (id.startsWith(prefix)) {
        return `export default ${JSON.stringify(id.slice(prefix.length))}`
      }
    },
  }
}

export default defineConfig({
  // The ort wasm is over the 25 MiB limit for one Cloudflare Workers asset.
  plugins: [contentScriptPaths(), react({}), dropOcclusionRuntimes()],
  publicDir: path.resolve('public'),
  resolve: {
    alias: {
      '@': path.resolve('src'),
    },
  },
  server: {
    strictPort: true,
    port: port,
    hmr: {
      clientPort: port,
    },
    open: false,
  },
  define: {
    'import.meta.env.VITE_TARGET_BROWSER': JSON.stringify(browser.name),
    'import.meta.env.VERSION': JSON.stringify(`${appVersion}-standalone`),
    'import.meta.env.VITE_STANDALONE': JSON.stringify('true'),
    'import.meta.env.VITE_DA_ENV': JSON.stringify('preview'),
    // Never resolves: the preview's background answers these requests itself.
    'import.meta.env.VITE_PROXY_URL': JSON.stringify(
      'https://api.danmaku-preview.invalid'
    ),
    'import.meta.env.VITE_PROXY_ORIGIN': JSON.stringify(
      'https://danmaku-preview.invalid'
    ),
    'import.meta.env.VITE_DA_BRANCH': JSON.stringify(gitBranch),
  },
  worker: {
    format: 'es',
    plugins: () => [contentScriptPaths()],
  },
  build: {
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        index: 'index.html',
        popup: 'standalone-popup.html',
      },
    },
    outDir: './build-standalone',
    // the minimum to support top-level await
    target: ['es2022', 'edge89', 'firefox89', 'chrome89', 'safari15'],
  },
  legacy: {
    skipWebSocketTokenCheck: true,
  },
  test: {
    setupFiles: ['src/tests/setupTestPlatform.ts', 'src/tests/mockI18n.ts'],
  },
})
