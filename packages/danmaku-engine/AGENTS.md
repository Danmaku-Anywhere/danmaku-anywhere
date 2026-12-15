# Agent context: packages/danmaku-engine

## Gotchas

- This is a thin wrapper around `@mr-quin/danmu` — rendering logic lives in that library, not here
- `@mr-quin/danmu` is pinned to an exact version (`0.21.0-rc.2`). The renderer uses its timeline mode (`createTimeline`): `DanmakuRenderer` hands it every comment as a timeline item with a measured width, and a clock that reads the media element's `currentTime`, `paused` and `playbackRate`. danmu lays the items out once and then shows, on every animation frame, the danmaku whose span holds the clock's time minus the offset. There are no video event listeners for playback, seeking or pausing; only the collapse pill counts listen to `timeupdate` and `seeked`.
- Widths must match what the page draws, so they are measured with the computed style of a probe node that carries a real danmaku's classes (`DanmakuProbeFn`). Custom CSS that changes the size of danmaku needs `updateConfig` to relayout.
- Collapse grouping and pill counts are computed here (`collapse/compile.ts`), not in danmu. A pill's count is looked up by media time, so it goes down again after a backward seek.
