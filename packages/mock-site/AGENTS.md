# Agent context: packages/mock-site

A fake anime streaming site that the extension's standalone preview runs on. `pnpm dev` serves it alone on port 3053; `pnpm build:site` builds it alone. There is no `build` script on purpose: `pnpm build:packages` builds every package that has one, and the extension imports `src/` directly.

## Data

Every show, season and episode comes from `src/catalog.json`. Add a show there and the home page, schedule, series page, watch pages and the preview's mock DanDanPlay all pick it up. `featured` names the show `/` redirects to. Episode `video` is one of the keys in `src/videos.ts`.

## Gotchas

- The preview's integration finds the page through `src/selectors.ts`. The title, season and episode elements on the watch page stay mounted across episode changes and only their text changes, because the extension rediscovers its XPath matches only when the title node is removed. Keep the season and episode elements holding bare numbers.
- Each episode's video `src` carries a `#show-season-episode` fragment so it differs between episodes that share a file; the extension notices a new episode by the `src` changing.
- Styles are scoped under `.ms-root` with `ms-` classes, because the site shares a page with the preview frame. Anything the extension injects lives in its own shadow roots.
- `./catalog` and `./selectors` are separate exports so the preview's Web Worker can import them without pulling in React or CSS.
