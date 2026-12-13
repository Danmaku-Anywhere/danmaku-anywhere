export interface I18nApi {
  getMessage(messageName: string, substitutions?: string | string[]): string
}

export const I18nApiSymbol = Symbol.for('I18nApi')
