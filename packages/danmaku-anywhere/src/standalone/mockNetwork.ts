import {
  bundledCatalogIndex,
  bundledManifestRaw,
} from '@/background/services/providers/bundledCatalog'
import ddpBangumi from '../../e2e/fixtures/ddp-bangumi.json'
import ddpSearch from '../../e2e/fixtures/ddp-search.json'
import { createPreviewComments } from './previewComments'

type MockHandler = (url: URL) => Response | undefined

function json(body: unknown, status = 200) {
  return Response.json(body, { status })
}

function catalog(url: URL): Response | undefined {
  if (url.pathname.endsWith('/manifest')) {
    return json({ manifests: bundledCatalogIndex() })
  }
  if (url.pathname.endsWith('/manifest/file')) {
    const file = url.searchParams.get('file') ?? ''
    const id = file.replace(/^src\/manifests\//, '').replace(/\.json$/, '')
    const raw = bundledManifestRaw(id)
    return raw ? json(raw) : json({ error: `no manifest ${file}` }, 404)
  }
  return undefined
}

function dandanplay(url: URL): Response | undefined {
  if (!url.pathname.includes('/ddp/api/v2/')) {
    return undefined
  }
  // The bangumi fixture is Frieren's, so other shows would list its episodes.
  if (url.pathname.includes('/search/anime')) {
    return json({
      ...ddpSearch,
      animes: ddpSearch.animes.filter(
        ({ animeId }) => animeId === ddpBangumi.bangumi.animeId
      ),
    })
  }
  if (url.pathname.includes('/bangumi/')) {
    return json(ddpBangumi)
  }
  if (url.pathname.includes('/comment/')) {
    const comments = createPreviewComments().map((comment, index) => ({
      cid: index + 1,
      ...comment,
    }))
    return json({ count: comments.length, comments })
  }
  return undefined
}

const BACKEND_HANDLERS: MockHandler[] = [catalog, dandanplay]

const PLACEHOLDER_COVER = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="420" viewBox="0 0 300 420">
<rect width="300" height="420" fill="#3a2f45"/>
<text x="150" y="220" fill="#e8a5c3" font-family="sans-serif" font-size="28" text-anchor="middle">Preview</text>
</svg>`

// Fixture covers point at the reserved .invalid domain.
function fixtureCover(url: URL): Response | undefined {
  if (!url.hostname.endsWith('.invalid')) {
    return undefined
  }
  if (!/\.(jpe?g|png|webp)$/i.test(url.pathname)) {
    return undefined
  }
  return new Response(PLACEHOLDER_COVER, {
    headers: { 'Content-Type': 'image/svg+xml' },
  })
}

// The preview has no backend and a page cannot call provider sites, so the
// background's requests are answered here: the source catalog from the
// manifests bundled into the build, DanDanPlay and its covers from the e2e
// fixtures. Anything else fails at once, the way an unreachable source would.
export function installMockNetwork(backendUrl: string) {
  const realFetch = globalThis.fetch.bind(globalThis)
  const backendOrigin = new URL(backendUrl).origin

  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.origin === self.location.origin) {
      return realFetch(request)
    }
    const handlers =
      url.origin === backendOrigin ? BACKEND_HANDLERS : [fixtureCover]
    for (const handler of handlers) {
      const response = handler(url)
      if (response) {
        return response
      }
    }
    return json({ error: `${url.host} is not available in the preview` }, 503)
  }
}
