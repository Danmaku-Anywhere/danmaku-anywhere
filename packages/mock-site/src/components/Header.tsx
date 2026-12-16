import { featuredEpisode, watchPath } from '../catalog'
import { useSettings } from '../SettingsProvider'
import { Icon } from './Icon'
import { Link } from './Link'

export function Header() {
  const { t, theme, toggleTheme, toggleLang } = useSettings()

  return (
    <header className="ms-header">
      <div className="ms-container ms-header-row">
        <Link to="/home" className="ms-logo">
          <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
            <rect width="30" height="30" rx="7" fill="#FFC83D" />
            <circle cx="19" cy="12" r="5" fill="#0B0D1A" />
            <rect x="6" y="19" width="18" height="3" rx="1.5" fill="#0B0D1A" />
          </svg>
          <span>{t.brand}</span>
        </Link>
        <nav className="ms-nav">
          <Link to="/home">{t.home}</Link>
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
