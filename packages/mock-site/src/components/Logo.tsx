import { useSettings } from '../SettingsProvider'
import { Link } from './Link'

export function Logo() {
  const { t } = useSettings()
  return (
    <Link to="/home" className="ms-logo">
      <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true">
        <rect width="30" height="30" rx="8" fill="#FFC83D" />
        <circle cx="19" cy="12" r="5" fill="#0B0D1A" />
        <rect x="6" y="19" width="18" height="3" rx="1.5" fill="#0B0D1A" />
      </svg>
      <span>{t.brand}</span>
    </Link>
  )
}
