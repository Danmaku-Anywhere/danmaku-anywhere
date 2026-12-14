# Agent context: packages/web-scraper

## Gotchas

- Runs in the browser extension context, not Node.js — browser APIs only
- Private to this repo; only the extension uses it. `main` points at `dist`, so build it before the extension resolves it
- `@types/chrome` is a peer dependency because the emitted `.d.ts` references the `chrome` namespace through the `/// <reference types="chrome" preserve="true" />` in `src/utils.ts`
- Never read the `chrome` or `browser` global (lint rejects it outside `src/browser.ts` and tests). Exported functions take a `ScraperBrowser`, or a `SessionRulesApi` for session rules, as their first parameter; the extension passes `scraperBrowser` and `platform.declarativeNetRequest`
