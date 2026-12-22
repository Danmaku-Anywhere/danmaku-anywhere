import { useEffect } from 'react'
import { episodeVideos, findEpisode, findShow } from './catalog'
import { Header } from './components/Header'
import { Link } from './components/Link'
import { Logo, LogoMark } from './components/Logo'
import { HomePage } from './pages/HomePage'
import { SeriesPage } from './pages/SeriesPage'
import { WatchPage } from './pages/WatchPage'
import { parseRoute, type Route, usePathname } from './router'
import { useSettings } from './SettingsProvider'

function Page({ route }: { route: Route }) {
  const { t } = useSettings()
  if (route.name === 'home') {
    return <HomePage />
  }
  if (route.name === 'series') {
    const show = findShow(route.showId)
    if (show) {
      return <SeriesPage key={show.id} show={show} />
    }
  }
  if (route.name === 'watch') {
    const current = findEpisode(route.showId, route.season, route.episode)
    if (current && route.part <= episodeVideos(current.episode).length) {
      return <WatchPage current={current} part={route.part} />
    }
  }
  return (
    <main className="ms-container ms-empty">
      <LogoMark />
      <p>{t.notFound}</p>
      <Link to="/home" className="ms-cta">
        {t.backHome}
      </Link>
    </main>
  )
}

export function App() {
  const { t, theme, lang } = useSettings()
  const route = parseRoute(usePathname())

  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  return (
    <div className="ms-root" data-theme={theme}>
      <Header />
      <Page route={route} />
      <footer className="ms-footer">
        <div className="ms-container ms-footer-row">
          <Logo />
          <div className="ms-footer-text">
            <p className="ms-tagline">{t.tagline}</p>
            <p>{t.footer}</p>
          </div>
        </div>
      </footer>
    </div>
  )
}
