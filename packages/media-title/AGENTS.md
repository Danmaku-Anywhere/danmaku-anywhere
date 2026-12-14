# Agent context: packages/media-title

## Gotchas

- Private workspace package: the extension imports `src/` directly, so there is no build step. Publishing it later means adding a build and `publishConfig` the way `danmaku-model/AGENTS.md` describes.
- The extension keys saved auto-mode matches by the title and season this package returns (`MediaInfo.getKey()`). A change that moves either for a name that already parsed orphans those matches, so add the name to the tests with its old output before changing a rule, and check `extractMediaInfo.test.ts` in the extension, which pins whole keys.
- `isReleaseYear` reads the clock: a four-digit number past next year counts as part of the title.
