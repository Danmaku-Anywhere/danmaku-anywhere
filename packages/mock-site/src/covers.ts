const files = import.meta.glob<string>('./media/covers/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

export const covers: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [
    path.slice(path.lastIndexOf('/') + 1, -'.webp'.length),
    url,
  ])
)
