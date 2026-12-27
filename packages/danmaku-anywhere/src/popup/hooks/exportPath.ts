import { sanitizeFilename } from '@/common/utils/utils'

export function exportPath(segments: string[]): string {
  return segments
    .filter((segment) => !['', '.', '..'].includes(segment.trim()))
    .map(sanitizeFilename)
    .join('/')
}

// Compares without case because Windows and macOS overwrite "a.xml" with
// "A.xml" when the zip is extracted.
export function withUniqueNames<T extends { name: string }>(files: T[]): T[] {
  const taken = new Set<string>()

  return files.map((file) => {
    const extensionStart = file.name.lastIndexOf('.')
    const base = file.name.slice(0, extensionStart)
    const extension = file.name.slice(extensionStart)

    let name = file.name
    for (let n = 2; taken.has(name.toLowerCase()); n++) {
      name = `${base} (${n})${extension}`
    }
    taken.add(name.toLowerCase())
    return { ...file, name }
  })
}
