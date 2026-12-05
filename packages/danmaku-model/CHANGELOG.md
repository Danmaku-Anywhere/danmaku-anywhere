# @danmaku-anywhere/danmaku-model

## 0.2.1

### Patch Changes

- 2f7de39: Parse and write danmaku XML with `fast-xml-parser` instead of `xml-js`. Exported XML now escapes `"` and `'` and no longer drops the escaping of text that already looks like an entity, and imports accept named entities such as `&nbsp;` as literal text instead of failing.

## 0.2.0

### Minor Changes

- First release under this name. Earlier versions were published to GitHub Packages as `@danmaku-anywhere/danmaku-converter`.
