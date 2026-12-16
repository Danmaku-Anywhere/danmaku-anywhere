# Agent context: packages/media-title

## Gotchas

- Private workspace package: the extension imports `src/` directly, so there is no build step. Publishing it later means adding a build and `publishConfig` the way `danmaku-model/AGENTS.md` describes.
- The extension keys saved auto-mode matches by the title and season this package returns (`MediaInfo.getKey()`). A change that moves either for a name that already parsed orphans those matches, so add the name to the tests with its old output before changing a rule, and check `extractMediaInfo.test.ts` in the extension, which pins whole keys.
- `isReleaseYear` reads the clock: a four-digit number past next year counts as part of the title.
- `identityKey` builds stored keys. Changing `normalizeTitle`, the season grammar in `season.ts`, or the tuple moves keys for names that already parsed; bump `IDENTITY_VERSION` with any change to the tuple's shape.
- One season grammar lives in `season.ts`. `parseSeasonField` reads a field that holds only the season (a bare `2` is season 2); `seasonOfTitle` reads a full title, where a bare number is never a season. The extension's ranker uses both, so add new spellings there, not in callers.
