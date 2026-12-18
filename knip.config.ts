import type { KnipConfig } from 'knip'

const config: KnipConfig = {
  // docs and legacy are not pnpm workspaces
  ignore: ['legacy/**'],
  workspaces: {
    '.': {
      entry: ['scripts/*.{ts,cjs}'],
    },
    'packages/integration-policy': {},
    'packages/media-title': {},
    'packages/mock-site': {},
    'packages/danmaku-model': {},
    'packages/danmaku-engine': {},
    'packages/web-scraper': {},
    'packages/extension-protocol': {},
    'packages/danmaku-anywhere': {
      entry: [
        'src/background/index.ts',
        'src/content/app/index.ts',
        'src/content/controller/index.tsx',
        'src/content/player/index.ts',
        'src/popup/index.tsx',
        'manifest.ts',
        'vite.config.ts',
      ],
      playwright: false,
      vite: false,
    },
  },
}

export default config
