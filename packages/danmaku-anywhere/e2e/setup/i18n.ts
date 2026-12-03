import { createInstance, type TOptions } from 'i18next'

import type enTranslation from '../../src/common/localization/locales/en/translation.json'
import { resources } from '../../src/common/localization/resources'

type Leaves<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : Leaves<T[K], `${Prefix}${K}.`>
}[keyof T & string]

type PluralSuffix = 'zero' | 'one' | 'two' | 'few' | 'many' | 'other'

type WithoutPlural<K> = K extends `${infer Base}_${PluralSuffix}` ? Base : K

export type TranslationKey = WithoutPlural<Leaves<typeof enTranslation>>

/**
 * Interpolation values for a key. A RegExp value is spliced into the pattern
 * as is, for a value the spec does not control or that is itself translated.
 */
export type TextValues = Record<string, string | number | RegExp>

type Translate = (key: string, options?: TOptions) => string

const translators: Translate[] = Object.keys(resources).map((lng) => {
  const instance = createInstance()
  void instance.init({
    resources,
    lng,
    initAsync: false,
    interpolation: { escapeValue: false },
  })
  return instance.t as unknown as Translate
})

// A RegExp count still has to pick a plural form, so it renders as this
// number (the "other" form in every shipped locale) and is swapped back after.
const COUNT_PLACEHOLDER = 987654321

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function alternatives(key: TranslationKey, values: TextValues = {}): string {
  const options: TOptions = {}
  const holes: [string, string][] = []
  for (const [name, value] of Object.entries(values)) {
    if (!(value instanceof RegExp)) {
      options[name] = value
      continue
    }
    const marker =
      name === 'count' ? String(COUNT_PLACEHOLDER) : `${holes.length}`
    options[name] = name === 'count' ? COUNT_PLACEHOLDER : marker
    holes.push([marker, `(?:${value.source})`])
  }

  const patterns = new Set(
    translators.map((t) => {
      let pattern = escapeRegExp(t(key, options))
      for (const [marker, source] of holes) {
        pattern = pattern.replaceAll(marker, source)
      }
      return pattern
    })
  )
  return [...patterns].join('|')
}

/**
 * Matches the whole text of `key` as rendered in any shipped locale, so a
 * spec names the string it expects without depending on its wording.
 */
export function uiText(key: TranslationKey, values?: TextValues): RegExp {
  return new RegExp(`^(?:${alternatives(key, values)})$`)
}

/** Like `uiText`, but only anchored at the start, for text followed by more. */
export function uiTextStart(key: TranslationKey, values?: TextValues): RegExp {
  return new RegExp(`^(?:${alternatives(key, values)})`)
}

/** Like `uiText`, but matches the translation anywhere inside the text. */
export function uiTextPart(key: TranslationKey, values?: TextValues): RegExp {
  return new RegExp(alternatives(key, values))
}
