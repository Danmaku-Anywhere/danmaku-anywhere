export interface DomApi {
  openOrClosedShadowRoot?(element: HTMLElement): ShadowRoot | null
}

export const DomApiSymbol = Symbol.for('DomApi')
