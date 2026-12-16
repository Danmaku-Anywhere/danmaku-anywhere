import { createRoot } from 'react-dom/client'
import { App } from './App'
import { landingPath } from './router'
import { SettingsProvider } from './SettingsProvider'
import './site.css'

export function mountMockSite(container: HTMLElement) {
  const landing = landingPath(location.pathname)
  if (landing) {
    history.replaceState(null, '', landing + location.search)
  }
  createRoot(container).render(
    <SettingsProvider>
      <App />
    </SettingsProvider>
  )
}
