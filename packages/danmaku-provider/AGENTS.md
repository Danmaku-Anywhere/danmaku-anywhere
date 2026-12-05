# Agent context: packages/danmaku-provider

## Gotchas

- Uses subpath exports. When adding a provider, add the subpath to `exports` in `package.json`
- Private to this repo; only the extension uses it. The top-level `main`/`exports` point at source
