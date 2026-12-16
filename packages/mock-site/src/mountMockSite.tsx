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
  const root = createRoot(container)
  root.render(
    <SettingsProvider>
      <App />
    </SettingsProvider>
  )
  return { unmount: () => root.unmount() }
}
