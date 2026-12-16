import { createRoot } from 'react-dom/client'
import { App } from './App'
import { featuredEpisode, watchPath } from './catalog'
import { SettingsProvider } from './settings'
import './site.css'

export function mountMockSite(container: HTMLElement) {
  if (location.pathname === '/') {
    history.replaceState(
      null,
      '',
      watchPath(featuredEpisode()) + location.search
    )
  }
  createRoot(container).render(
    <SettingsProvider>
      <App />
    </SettingsProvider>
  )
}
