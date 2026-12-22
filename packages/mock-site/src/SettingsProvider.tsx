import { createContext, type ReactNode, useContext, useState } from 'react'
import type { Lang } from './catalog'
import { NAVIGATE_EVENT } from './router'
import { strings } from './strings'

type Theme = 'light' | 'dark'

const THEME_KEY = 'mock-site:theme'
const LANG_KEY = 'mock-site:lang'

// A ?theme= or ?lang= in the url wins over storage on load and stays in the
// url across navigation, so a toggle has to rewrite it too.
function remember(key: string, param: string, value: string) {
  localStorage.setItem(key, value)
  const url = new URL(location.href)
  if (url.searchParams.has(param)) {
    url.searchParams.set(param, value)
    history.replaceState(history.state, '', url)
    window.dispatchEvent(new Event(NAVIGATE_EVENT))
  }
}

function initialTheme(): Theme {
  const value =
    new URLSearchParams(location.search).get('theme') ??
    localStorage.getItem(THEME_KEY)
  if (value === 'light' || value === 'dark') {
    return value
  }
  return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function initialLang(): Lang {
  const value =
    new URLSearchParams(location.search).get('lang') ??
    localStorage.getItem(LANG_KEY)
  if (value === 'zh' || value === 'en') {
    return value
  }
  return navigator.language.startsWith('zh') ? 'zh' : 'en'
}

interface Settings {
  theme: Theme
  lang: Lang
  t: (typeof strings)[Lang]
  toggleTheme: () => void
  toggleLang: () => void
}

const SettingsContext = createContext<Settings | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState(initialTheme)
  const [lang, setLang] = useState(initialLang)

  function toggleTheme() {
    const next = theme === 'dark' ? 'light' : 'dark'
    remember(THEME_KEY, 'theme', next)
    setTheme(next)
  }

  function toggleLang() {
    const next = lang === 'zh' ? 'en' : 'zh'
    remember(LANG_KEY, 'lang', next)
    setLang(next)
  }

  return (
    <SettingsContext
      value={{ theme, lang, t: strings[lang], toggleTheme, toggleLang }}
    >
      {children}
    </SettingsContext>
  )
}

export function useSettings(): Settings {
  const settings = useContext(SettingsContext)
  if (!settings) {
    throw new Error('useSettings needs a SettingsProvider')
  }
  return settings
}
