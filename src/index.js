import { handleApi } from './api.js';
import { homePage, projectsPage, projectPage, contactPage, notFound, sitemap } from './pages.js';
import { jsonError, origin } from './util.js';
import { getObject } from './storage.js';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith('/api/')) return await handleApi(request, env, url);
      if (path.startsWith('/img/')) return await serveImage(request, env, ctx, path.slice(5));
      if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });

      // ერთი მისამართი თითო გვერდზე: ბოლო „/“ გადამისამართდება
      if (path.length > 1 && path.endsWith('/') && /^\/(projects|category|contact)/.test(path)) {
        return Response.redirect(url.origin + path.replace(/\/+$/, '') + url.search, 301);
      }
      if (path === '/') return await homePage(env, url);
      if (path === '/projects') return await projectsPage(env, url);
      let m;
      if ((m = path.match(/^\/category\/([a-z0-9-]+)$/))) return await projectsPage(env, url, m[1]);
      if ((m = path.match(/^\/projects\/([^/]+)$/))) return await projectPage(env, url, request, decodeURIComponent(m[1]).toLowerCase());
      if (path === '/contact') return await contactPage(env, url);
      if (path === '/sitemap.xml') return await sitemap(env, url);
      if (path === '/robots.txt') {
        return new Response(`User-agent: *\nDisallow: /admin\nDisallow: /api/\nSitemap: ${origin(env, url)}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain' } });
      }
      const asset = await env.ASSETS.fetch(request);
      if (asset.status === 404) return await notFound(env, url);
      return asset;
    } catch (e) {
      console.error(e);
      if (path.startsWith('/api/')) return jsonError('სერვერის შეცდომა. სცადეთ თავიდან.', 500);
      return new Response('სერვერის შეცდომა. სცადეთ ცოტა ხანში.', { status: 500, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  },
};

// ფოტოები R2 საცავიდან; გასაღები უნიკალურია, ამიტომ ქეში მუდმივია
async function serveImage(request, env, ctx, key) {
  // საწყისი პროექტების ფოტოები კოდთან ერთად ინახება (public/seed)
  if (/^seed\/\d{3}-(lg|md|sm|xs)\.jpg$/.test(key)) {
    const r = await env.ASSETS.fetch(new URL('/' + key, request.url));
    if (!r.ok) return new Response('Not found', { status: 404 });
    const h = new Headers(r.headers);
    h.set('cache-control', 'public, max-age=31536000, immutable');
    return new Response(r.body, { headers: h });
  }
  if (!/^[a-z0-9]+\/[a-f0-9-]{36}\.(jpg|png|webp)$/.test(key)) return new Response('Not found', { status: 404 });
  const cache = caches.default;
  const cacheKey = new Request(new URL(request.url).toString(), { method: 'GET' });
  const hit = await cache.match(cacheKey);
  if (hit) return hit;
  const obj = await getObject(env, key);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers();
  headers.set('content-type', obj.contentType);
  headers.set('cache-control', 'public, max-age=31536000, immutable');
  headers.set('x-content-type-options', 'nosniff');
  const res = new Response(obj.body, { headers });
  ctx.waitUntil(cache.put(cacheKey, res.clone()));
  return res;
}
