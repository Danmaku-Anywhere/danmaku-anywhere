import { mountMockSite } from './mountMockSite'

const container = document.getElementById('mock-site')
if (!container) {
  throw new Error('The page needs a #mock-site element')
}
mountMockSite(container)
