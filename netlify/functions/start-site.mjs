// Anyone can type in their business and see their own preview right away.
import { db, json, readJson, sameOrigin, clean, isEmail, newCode, logEvent, tellBrad, SITE_URL } from '../../lib/core.mjs';
import { leadsLink } from '../../lib/leads.mjs';
export default async (req) => {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  const b = await readJson(req, 6000);
  if (!b) return json(400, { error: 'bad request' });
  const name = clean(b.name, 80); const city = clean(b.city, 60); const phone = clean(b.phone, 30);
  const email = clean(b.email, 200).toLowerCase();
  const services = clean(b.services, 400).split(/[\n,]/).map((s) => clean(s, 60)).filter(Boolean).slice(0, 6);
  if (b.website || Date.now() - Number(b.ts || 0) < 2500) return json(400, { error: 'try again' });
  if (!name || !services.length || (email && !isEmail(email))) return json(400, { error: 'missing fields' });
  const hour = new Date(Date.now() - 36e5).toISOString();
  if ((await db.select('prospects', `source=eq.web&created_at=gte.${hour}&select=id&limit=30`)).length >= 30) return json(429, { error: 'try later' });
  const code = newCode(10);
  await db.insert('prospects', {
    code, source: 'web', status: 'hold', business_name: name, city: city || null, phone: phone || null, contact_email: email || null,
    site_data: { name, city, phone, services }, expires_at: new Date(Date.now() + 30 * 864e5).toISOString(),
  });
  const a = b.ad && typeof b.ad === 'object' ? { campaign: clean(b.ad.campaign, 60), keyword: clean(b.ad.keyword, 80), ad: clean(b.ad.ad, 30) } : null;
  await logEvent('web_preview', code, a?.campaign ? { ad: a } : {});
  await tellBrad(`New preview: ${name}${city ? `, ${city}` : ''}\nDoes: ${services.join(', ')}\n${a?.campaign ? `From an ad for "${a.keyword}"` : 'Not from an ad'}\n${SITE_URL}/p/${code}?me=1\n\nAll leads: ${leadsLink()}`, true);
  return json(200, { url: `/p/${code}` });
};
export const config = { path: '/api/start', method: 'POST' };
