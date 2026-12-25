// People who made a preview on the site: alerts, the link they ask for, at most
// two reminders, and the footer every commercial email needs in Canada
// (who sent it, a mailing address, and a way to stop).
import { createHmac, timingSafeEqual } from 'node:crypto';
import { db, q, settings, claim, unclaim, sendEmail, logEvent, SITE_URL } from './core.mjs';

const DAY = 864e5;
const sign = (what) => createHmac('sha256', `link:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(what).digest('hex').slice(0, 40);
export const signedOk = (what, sig) => {
  const a = Buffer.from(sign(what)); const b = Buffer.from(String(sig || ''));
  return a.length === b.length && timingSafeEqual(a, b);
};
export const leadsLink = () => `${SITE_URL}/leads/${sign('leads')}`;
export const stopLink = (kind, id) => `${SITE_URL}/stop/${kind}/${id}/${sign(`stop:${kind}:${id}`)}`;

// kind is 'p' for a preview, 'o' for an order.
export const mailAddress = (cfg) => (typeof cfg.email_address === 'string' ? cfg.email_address.trim() : '');
export const footer = (cfg, kind, id) => `\n\nBlatant Engagement\n${mailAddress(cfg) ? `${mailAddress(cfg)}\n` : ''}${SITE_URL}\n\nStop these emails: ${stopLink(kind, id)}`;
export const leadEmailsOn = (cfg) => cfg.lead_emails_enabled === true && !!mailAddress(cfg);
export const stopped = async (email) => !!(await db.one('be_unsubscribes', `email=eq.${q(String(email).toLowerCase())}&select=email`));

export const OPTIN_TEXT = 'Also send me up to two reminders about this preview. I can stop them any time.';
const day = (d) => new Date(d).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Edmonton' });
const url = (p) => `${SITE_URL}/p/${p.code}`;

// The wording Brad approves. Their business name stays out on purpose: anyone
// can type anything into the form, and it must not end up in someone's inbox.
export const TEXTS = {
  link: { subject: () => 'Your website preview', text: (p) => `Hi,\n\nHere is the website preview you made:\n${url(p)}\n\nIt stays up until ${day(p.expires_at)}. If you like it, pay on that page and the real site goes live right away: $700 for one page, or $1,200 for four. You have 7 days to ask for a refund.\n\nQuestions? Reply to this email.` },
  nudge1: { subject: () => 'Your website preview is still up', text: (p) => `Hi,\n\nThe website preview you made is still here:\n${url(p)}\n\nIt is only a starting point. Once it is yours, you can change the wording, add your equipment and photos, and pick your own web address.\n\nIf something is holding you back, reply and tell us.` },
  nudge2: { subject: (p) => `Your preview comes down ${day(p.expires_at)}`, text: (p) => `Hi,\n\nThe website preview you made comes down on ${day(p.expires_at)}:\n${url(p)}\n\nIf you do not want it, ignore this. It is the last email we will send about it.` },
};
export async function sendLead(which, p, cfg) {
  const t = TEXTS[which];
  await sendEmail({ to: p.contact_email, subject: t.subject(p), text: t.text(p) + footer(cfg, 'p', p.id), stop: stopLink('p', p.id) });
  await logEvent('lead_email', p.id, { which });
}

export async function nudges(now = new Date()) {
  const cfg = await settings();
  if (!leadEmailsOn(cfg)) return 0;
  const at = (days) => new Date(now.getTime() + days * DAY).toISOString();
  const base = 'source=eq.web&status=eq.hold&optin_at=not.is.null&contact_email=not.is.null&select=*&limit=50';
  const due = [
    ...(await db.select('prospects', `${base}&nudge1_at=is.null&link_sent_at=lte.${at(-2)}&link_sent_at=gte.${at(-10)}&expires_at=gte.${at(6)}`)).map((p) => ['nudge1', p]),
    ...(await db.select('prospects', `${base}&nudge2_at=is.null&link_sent_at=lte.${at(-3)}&expires_at=lte.${at(5)}&expires_at=gte.${at(1)}`)).map((p) => ['nudge2', p]),
  ];
  let sent = 0;
  for (const [which, p] of due) {
    if (await stopped(p.contact_email) || !(await claim('prospects', p.id, `${which}_at`))) continue;
    try { await sendLead(which, p, cfg); sent += 1; } catch (e) { console.error(which, e.message); await unclaim('prospects', p.id, `${which}_at`); }
  }
  return sent;
}

export async function leadList(days = 60) {
  const since = new Date(Date.now() - days * DAY).toISOString();
  const people = await db.select('prospects', `source=eq.web&created_at=gte.${since}&select=id,code,created_at,status,business_name,city,phone,contact_email,optin_at,scan_count,site_data&order=created_at.desc&limit=300`);
  const ev = await db.select('be_events', `created_at=gte.${since}&select=kind,ref,detail&limit=3000`);
  const paying = new Set(ev.filter((e) => e.kind === 'checkout_started').map((e) => e.ref));
  const ad = new Map(ev.filter((e) => e.kind === 'web_preview').map((e) => [e.ref, e.detail?.ad?.keyword || '']));
  return people.map((p) => ({ ...p, keyword: ad.get(p.code) || '', services: p.site_data?.services || [],
    stage: p.status === 'paid' ? 'Bought' : p.status === 'optout' ? 'Took it down' : paying.has(p.id) ? 'Opened the payment page' : p.scan_count > 0 ? 'Came back to it' : 'Saw their preview' }));
}
