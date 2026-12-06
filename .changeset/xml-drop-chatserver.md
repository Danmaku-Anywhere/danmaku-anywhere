---
'@danmaku-anywhere/danmaku-model': patch
---

`commentsToXml` no longer writes a `<chatserver>` element. Parsers of the common XML danmaku format ignore it, and the other header fields are unchanged.
