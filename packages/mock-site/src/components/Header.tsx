import { featuredEpisode, watchPath } from '../catalog'
import { parseRoute, usePathname } from '../router'
import { useSettings } from '../SettingsProvider'
import { Icon } from './Icon'
import { Link } from './Link'
import { Logo } from './Logo'

export function Header() {
  const { t, theme, toggleTheme, toggleLang } = useSettings()
  const onHome = parseRoute(usePathname()).name === 'home'

  return (
    <header className="ms-header">
      <div className="ms-container ms-header-row">
        <Logo />
        <nav className="ms-nav">
          <Link to="/home" aria-current={onHome ? 'page' : undefined}>
            {t.home}
          </Link>
          <Link to={watchPath(featuredEpisode())}>{t.thisSeason}</Link>
        </nav>
        <div className="ms-header-actions">
          <button
            type="button"
            className="ms-button"
            onClick={toggleLang}
            aria-label={t.switchLangLabel}
          >
            {t.switchLang}
          </button>
          <button
            type="button"
            className="ms-button ms-icon-button"
            onClick={toggleTheme}
            aria-label={t.themeLabel}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>
      </div>
    </header>
  )
}
