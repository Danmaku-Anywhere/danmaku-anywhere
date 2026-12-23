import { defineConfig } from '@playwright/test'

const isCI = !!process.env.CI
const port = 4183

export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/preview',
  timeout: 60_000,
  webServer: {
    command: `pnpm run standalone:build && pnpm run standalone:serve --port ${port} --strictPort`,
    cwd: '../..',
    port,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  reporter: isCI
    ? [
        ['list'],
        [
          'html',
          { open: 'never', outputFolder: '../../playwright-report/preview' },
        ],
      ]
    : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chromium',
    locale: 'zh-CN',
    trace: 'retain-on-failure',
  },
})
