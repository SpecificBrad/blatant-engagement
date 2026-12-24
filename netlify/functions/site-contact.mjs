// A client site's contact form. Emails the client; nothing is kept but a count.
import { db, json, readJson, sameOrigin, clean, q, isEmail, sendEmail, logEvent } from '../../lib/core.mjs';
export default async (req) => {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  const b = await readJson(req, 8000);
  if (!b) return json(400, { error: 'bad request' });
  if (b.website) return json(200, { ok: true });
  const name = clean(b.name, 80); const reach = clean(b.reach, 120); const message = clean(b.message, 2000);
  if (!name || !reach || !message) return json(400, { error: 'missing fields' });
  const site = await db.one('sites', `slug=eq.${q(clean(b.site, 60))}&status=eq.live&select=id,data`);
  if (!site || !isEmail(site.data?.email)) return json(404, { error: 'not found' });
  // A flood on one form stops at 20 a day instead of filling the client's inbox.
  const since = new Date(Date.now() - 864e5).toISOString();
  if ((await db.select('be_events', `kind=eq.site_message&ref=eq.${site.id}&created_at=gte.${since}&select=id&limit=20`)).length >= 20) return json(429, { error: 'try later' });
  await logEvent('site_message', site.id);
  try {
    await sendEmail({ to: site.data.email, replyTo: isEmail(reach) ? reach : undefined, subject: `Website message from ${name}`, text: `${name}\n${reach}\n\n${message}\n\nSent from the contact form on your website.` });
  } catch (e) { console.error(e.message); return json(502, { error: 'not sent' }); }
  return json(200, { ok: true });
};
export const config = { path: '/api/site-contact', method: 'POST' };
