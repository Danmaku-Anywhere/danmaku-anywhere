# @danmaku-anywhere/extension-protocol

## 0.2.0

### Minor Changes

- a58a98d: Keep the `searchApiConfig` and `chapterApiConfig` fields of API mode Kazumi rules, so the extension can run API-based search and chapter requests instead of refusing them.
- b8c509b: `setRequestHeaders` now answers with the id of the header rule it installed, and the new `removeRequestHeaders` action removes that rule again. Extensions from before this change answer `setRequestHeaders` with no id.

### Patch Changes

- Updated dependencies [2f7de39]
  - @danmaku-anywhere/danmaku-model@0.2.1
