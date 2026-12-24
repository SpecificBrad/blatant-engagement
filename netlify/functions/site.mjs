// Serves client sites: /s/<slug> on our domain, and any connected custom domain
// (the edge function rewrites those to /_h/<host>/...).
import { db, page, q, NOINDEX, SITE_URL } from '../../lib/core.mjs';
import { siteHtml, PAGE_KEYS } from '../../lib/site.mjs';
import { notice } from '../../lib/shell.mjs';

export default async (req, context) => {
  const { slug, host } = context.params;
  const key = (context.params.page || '').toLowerCase();
  const where = host ? `domain=eq.${q(host.toLowerCase().replace(/^www\./, ''))}` : `slug=eq.${q(slug || '')}`;
  const site = await db.one('sites', `${where}&status=eq.live&select=*`);
  if (!site || !PAGE_KEYS.includes(key) || (site.pages !== 4 && key)) return page(404, notice('Page not found', 'Check the address and try again.'), NOINDEX);
  const photos = (await db.select('site_photos', `site_id=eq.${site.id}&select=id&order=created_at.asc&limit=12`)).map((r) => r.id);
  const own = site.domain && site.domain_ready_at;
  const suffix = key ? `/${key}` : '';
  const html = siteHtml(site, {
    page: key, photos, base: host ? '' : `/s/${site.slug}`, indexable: !!(host || !own),
    canonical: own ? `https://${site.domain}${suffix || '/'}` : `${SITE_URL}/s/${site.slug}${suffix}`,
  });
  return page(200, html, { 'Cache-Control': 'public, max-age=0, must-revalidate' });
};
export const config = { path: ['/s/:slug', '/s/:slug/:page', '/_h/:host', '/_h/:host/:page'], method: 'GET' };
