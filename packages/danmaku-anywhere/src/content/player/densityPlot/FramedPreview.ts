/**
 * Holds the latest offset of a drag and previews it at most once a frame,
 * skipping values the host already shows.
 */
export class FramedPreview {
  private frame: number | undefined
  private next: number | null = null

  constructor(
    private readonly getOffset: () => number,
    private readonly preview: (offsetMs: number) => void
  ) {}

  set(offsetMs: number) {
    this.next = offsetMs
    this.frame ??= requestAnimationFrame(() => this.flush())
  }

  flush() {
    if (this.frame !== undefined) {
      cancelAnimationFrame(this.frame)
      this.frame = undefined
    }
    const next = this.next
    this.next = null
    if (next !== null && next !== this.getOffset()) {
      this.preview(next)
    }
  }
}
