// The player keeps its danmaku in a closed shadow root, which a script on the
// page cannot reach through the host element. Wrapping attachShadow before the
// player loads keeps a reference to it without opening it.
export function captureShadowRoot(hostId: string): () => ShadowRoot | null {
  let captured: ShadowRoot | null = null
  const attachShadow = Element.prototype.attachShadow
  Element.prototype.attachShadow = function (
    this: Element,
    init: ShadowRootInit
  ) {
    const root = attachShadow.call(this, init)
    if (this.id === hostId) {
      captured = root
    }
    return root
  }
  return () => captured
}
