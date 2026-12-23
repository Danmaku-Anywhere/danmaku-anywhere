# Agent context: packages/mock-site

A fake anime streaming site that the extension's standalone preview runs on. `pnpm dev` serves it alone on port 3053; `pnpm build:site` builds it alone. Don't add a `build` script: `pnpm build:packages` would build this package, and the extension imports `src/` directly.

## Data

Every show, season and episode comes from `src/catalog.json`. Add a show there and the home page, schedule, series page, watch pages and the preview's mock DanDanPlay all pick it up. `featured` names the show `/` redirects to. Episode `video` is one of the keys in `src/videos.ts`, or a list of them for an episode the site plays as several videos in a row (`/watch/<show>/<season>/<episode>/<part>`); Freelancer S1E3 is the one to try the extension's segment mode on. A show's `poster` is one of `posterScenes` in `src/catalog.ts`; each scene is drawn in `src/components/Poster.tsx` from the show's three `colors`. A cover image at `src/media/covers/<show id>.webp` (600x900) replaces the drawn scene for that show. Strip every metadata chunk (EXIF, XMP, ICC) from a cover before committing it.

Every episode has a title and a synopsis in both languages. Its danmaku lives in `src/danmaku.json` and its comment section in `src/comments.json`, both keyed `<show id>/<season>/<episode>`; `src/episodeContent.test.ts` fails if an episode is missing either. The preview's mock DanDanPlay serves an episode's danmaku lines (times within the episode, two minutes per video) and adds its own marker at every tenth second. Adding episodes means adding their danmaku and comments in the same change.

## Gotchas

- The preview's integration finds the page through `src/selectors.ts`. The title, season and episode elements on the watch page stay mounted across episode changes and only their text changes, because the extension rediscovers its XPath matches only when the title node is removed. Keep the season and episode elements holding bare numbers.
- Each episode's video `src` carries a `#show-season-episode` fragment, plus `-part<n>` in a split episode, so it differs between videos that share a file; the extension notices a new video by the `src` changing. The clip itself is downloaded first and played from a blob URL (`src/useClipUrl.ts`), because Cloudflare's static assets ignore range requests and seeking would restart the video.
- Styles are scoped under `.ms-root` with `ms-` classes, because the site shares a page with the preview frame. Anything the extension injects lives in its own shadow roots.
- `./catalog` and `./selectors` are separate exports so the preview's Web Worker can import them without pulling in React or CSS.
- The page scrolls in the element the site is mounted in, not in `.ms-root`. `site.css` themes that scrollbar with `:has(> .ms-root[data-theme])`, and the preview's toolbar in `packages/danmaku-anywhere/index.html` picks its dark variant the same way, so keep `data-theme` on `.ms-root`.
- The player handles its keyboard shortcuts only while it has focus, so they never compete with the extension's or with typing in the comment box.
