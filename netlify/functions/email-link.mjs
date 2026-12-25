// "Email me this link", on a preview someone made on the site.
import { db, q, json, readJson, sameOrigin, clean, isCode, isEmail, settings, claim, unclaim } from '../../lib/core.mjs';
import { leadEmailsOn, stopped, sendLead, OPTIN_TEXT } from '../../lib/leads.mjs';
export default async (req) => {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  const b = await readJson(req, 2000); const email = clean(b?.email, 200).toLowerCase();
  if (!b || !isCode(b.code) || !isEmail(email)) return json(400, { error: 'Check the email address.' });
  const cfg = await settings();
  if (!leadEmailsOn(cfg)) return json(503, { error: 'Email is not available yet. Copy the link instead.' });
  const p = await db.one('prospects', `code=eq.${b.code}&source=eq.web&status=eq.hold&expires_at=gte.${new Date().toISOString()}&select=*`);
  if (!p) return json(404, { error: 'This preview is gone.' });
  if (await stopped(email)) return json(409, { error: 'This address asked us not to email it.' });
  const since = (ms) => new Date(Date.now() - ms).toISOString();
  if ((await db.select('be_events', `kind=eq.lead_email&created_at=gte.${since(36e5)}&select=id&limit=20`)).length >= 20
    || (await db.select('prospects', `contact_email=eq.${q(email)}&link_sent_at=gte.${since(864e5)}&select=id&limit=3`)).length >= 3) return json(429, { error: 'Too many emails just now. Copy the link instead.' });
  if (!(await claim('prospects', p.id, 'link_sent_at'))) return json(409, { error: 'We already emailed this link.' });
  try {
    const [saved] = await db.update('prospects', `id=eq.${p.id}`, { contact_email: email, ...(b.remind === true ? { optin_at: new Date().toISOString(), optin_text: OPTIN_TEXT } : {}) });
    await sendLead('link', saved, cfg);
    return json(200, { ok: true });
  } catch (e) {
    console.error('email-link', e.message); await unclaim('prospects', p.id, 'link_sent_at');
    return json(502, { error: 'That did not send. Copy the link instead.' });
  }
};
export const config = { path: '/api/email-link', method: 'POST' };
