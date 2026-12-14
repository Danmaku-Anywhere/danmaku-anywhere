const clones = new WeakSet<HTMLVideoElement>()

export function markOcclusionClone(video: HTMLVideoElement): void {
  clones.add(video)
}

export function isOcclusionClone(video: HTMLVideoElement): boolean {
  return clones.has(video)
}
