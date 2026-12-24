// The client's private self-service page. The link's token is the only key.
import { db, json, readJson, isToken, isUuid, clean, isEmail, sendEmail, tellBrad, logEvent, OWNER_EMAIL, SITE_URL } from '../../lib/core.mjs';
import { sanitizeEdit } from '../../lib/content.mjs';

const MAX_PHOTOS = 8;
export default async (req) => {
  const token = req.headers.get('x-edit-token') || '';
  if (!isToken(token)) return json(404, { error: 'not found' });
  const site = await db.one('sites', `edit_token=eq.${token}&select=*`);
  if (!site) return json(404, { error: 'not found' });
  const order = await db.one('orders', `id=eq.${site.order_id}&select=id,email,domain_wanted`);
  const photos = async () => (await db.select('site_photos', `site_id=eq.${site.id}&select=id&order=created_at.asc`)).map((r) => r.id);

  if (req.method === 'GET') {
    return json(200, { data: sanitizeEdit(site.data), pages: site.pages, photos: await photos(), domain_wanted: order.domain_wanted, domain: site.domain, domain_ready: !!site.domain_ready_at, transfer_to: site.transfer_to, url: site.domain_ready_at ? `https://${site.domain}` : `${SITE_URL}/s/${site.slug}` });
  }
  const b = await readJson(req, 1_500_000);
  if (!b) return json(400, { error: 'too large or unreadable' });

  if (b.action === 'save') {
    const data = sanitizeEdit(b.data);
    if (!data.name) return json(400, { error: 'Your business name is needed.' });
    if (data.email && !isEmail(data.email)) return json(400, { error: 'That email address does not look right.' });
    await db.update('sites', `id=eq.${site.id}`, { data, edited_at: new Date().toISOString() });
    return json(200, { ok: true });
  }
  if (b.action === 'photo') {
    if ((await photos()).length >= MAX_PHOTOS) return json(400, { error: `Up to ${MAX_PHOTOS} photos. Remove one first.` });
    const m = /^data:image\/(jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(b.photo || '');
    const head = m && Buffer.from(m[2].slice(0, 24), 'base64');
    const real = head && (m[1] === 'jpeg' ? head[0] === 0xff && head[1] === 0xd8 : head.toString('latin1', 0, 4) === 'RIFF' && head.toString('latin1', 8, 12) === 'WEBP');
    if (!real) return json(400, { error: 'That file is not a photo we can use.' });
    const [row] = await db.insert('site_photos', { site_id: site.id, mime: `image/${m[1]}`, data_b64: m[2] });
    await db.update('sites', `id=eq.${site.id}`, { edited_at: new Date().toISOString() });
    return json(200, { id: row.id });
  }
  if (b.action === 'remove-photo' && isUuid(b.id)) {
    await db.remove('site_photos', `id=eq.${b.id}&site_id=eq.${site.id}`);
    return json(200, { ok: true });
  }
  if (b.action === 'domain') {
    const wanted = clean(b.domain, 80).toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, '');
    const to = clean(b.transfer_to, 80);
    if (wanted && !/^[a-z0-9][a-z0-9-]{0,61}\.(com|ca|net|org)$/.test(wanted)) return json(400, { error: 'Use a name ending in .com, .ca, .net or .org.' });
    if (wanted && !site.domain && wanted !== order.domain_wanted) {
      await db.update('orders', `id=eq.${order.id}`, { domain_wanted: wanted });
      await notify(site, `Wants the web address ${wanted}. Buy it at Porkbun.`);
    }
    if (to && to !== site.transfer_to) {
      await db.update('sites', `id=eq.${site.id}`, { transfer_to: to });
      await notify(site, `Ready to receive the domain. Their Porkbun username: ${to}`);
    }
    return json(200, { ok: true });
  }
  if (b.action === 'help') {
    const text = clean(b.message, 3000);
    if (!text) return json(400, { error: 'Type your question first.' });
    await logEvent('help', site.id);
    // Reply-to is the client, so answering this email answers them.
    await sendEmail({ to: OWNER_EMAIL, replyTo: order.email, subject: `[BE client] ${site.data.name}`, text: `${text}\n\nFrom ${order.email}\nSite: ${SITE_URL}/s/${site.slug}` });
    return json(200, { ok: true });
  }
  return json(400, { error: 'bad request' });
};
async function notify(site, line) {
  const text = `${site.data.name}: ${line}`;
  await tellBrad(text);
  await sendEmail({ to: OWNER_EMAIL, subject: `[BE domain] ${site.data.name}`, text }).catch((e) => console.error(e.message));
}
export const config = { path: '/api/edit', method: ['GET', 'POST'] };
