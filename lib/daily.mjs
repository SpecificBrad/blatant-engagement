// Once a day: client follow-up, the mailing batch, domain checks, and a report.
import { db, settings, claim, unclaim, sendEmail, tellBrad, logEvent, stripeLive, SITE_URL, POSTGRID_URL, OWNER_EMAIL, PACKAGES } from './core.mjs';
import { ownerLink } from './owner.mjs';
import { letterHtml } from './letter.mjs';
import { nudges, footer, stopped, stopLink, mailAddress, leadEmailsOn, leadsLink } from './leads.mjs';

const DAY = 864e5;
const ago = (now, days) => new Date(now.getTime() - days * DAY).toISOString();

// ── Paying clients ──────────────────────────────────────────────────────────
const NOTES = {
  remind1_at: { after: 2, until: 12, onlyUnedited: true, subject: (n) => `${n}: add your details`, text: (s) => `Hi,\n\nYour website is live, but it still only has what was in your public listing. Two minutes with this link fixes that: add your equipment, safety tickets and a photo or two.\n\n${SITE_URL}/edit/${s.edit_token}` },
  remind2_at: { after: 6, until: 20, onlyUnedited: true, subject: (n) => `${n}: last nudge about your details`, text: (s) => `Hi,\n\nThis is the last reminder. Your site works as it is, but a photo and an equipment list are what a customer looks for first.\n\n${SITE_URL}/edit/${s.edit_token}\n\nIf you would rather send the details to us, reply to this email with them.` },
  checkin_at: { after: 14, until: 28, subject: (n) => `${n}: is the website right?`, text: (s) => `Hi,\n\nYour site has been up two weeks. If anything is wrong or missing, you can fix it here, or reply and tell us.\n\n${SITE_URL}/edit/${s.edit_token}` },
  month_at: { after: 35, until: 60, subject: (n) => `${n}: one month in`, text: (s) => `Hi,\n\nYour site has been up a month. Two things worth doing if you have not yet: put the address on your invoices and your truck, and add it to your vendor profiles.\n\nIf you know another outfit that needs a site, they can see theirs at ${SITE_URL}/start/ before paying anything.\n\nThis is the last scheduled email from us. Your edit link keeps working:\n${SITE_URL}/edit/${s.edit_token}` },
};
export async function followUps(now = new Date()) {
  const cfg = await settings(); let sent = 0;
  // Check-ins count as commercial email, so none go out without a mailing address.
  if (!mailAddress(cfg)) return 0;
  for (const [column, n] of Object.entries(NOTES)) {
    const due = await db.select('orders', `${column}=is.null&refunded_at=is.null&confirm_sent_at=not.is.null&created_at=lte.${ago(now, n.after)}&created_at=gte.${ago(now, n.until)}&select=id,email&limit=20`);
    for (const o of due) {
      const s = await db.one('sites', `order_id=eq.${o.id}&status=eq.live&select=edit_token,edited_at,data`);
      if (!s || (n.onlyUnedited && s.edited_at) || await stopped(o.email)) continue;
      if (!(await claim('orders', o.id, column))) continue;
      try {
        await sendEmail({ to: o.email, subject: n.subject(s.data.name), text: n.text(s) + footer(cfg, 'o', o.id), stop: stopLink('o', o.id) });
        sent += 1;
      } catch (e) { console.error('follow-up', e.message); await unclaim('orders', o.id, column); }
    }
  }
  return sent;
}

// ── Domains ─────────────────────────────────────────────────────────────────
export async function checkDomains() {
  let ready = 0;
  for (const s of await db.select('sites', 'domain=not.is.null&domain_ready_at=is.null&status=eq.live&select=id,order_id,domain,data,edit_token&limit=20')) {
    try {
      const r = await fetch(`https://${s.domain}/`, { signal: AbortSignal.timeout(6000), redirect: 'follow' });
      if (!r.ok || !(await r.text()).includes('Site by <a href="https://blatantengagement.com">')) continue;
    } catch { continue; }
    const o = await db.one('orders', `id=eq.${s.order_id}&select=email`);
    if (!(await claim('sites', s.id, 'domain_ready_at'))) continue;
    try {
      await sendEmail({ to: o.email, subject: `${s.domain} is working`, text: `Hi,\n\nYour website now answers at https://${s.domain}\n\nThe address is registered for the first year. To move it into your own name, open your edit page and look for "Move the address into your own account":\n${SITE_URL}/edit/${s.edit_token}${footer(await settings(), 'o', s.order_id)}` });
      ready += 1;
    } catch (e) { console.error('domain email', e.message); await unclaim('sites', s.id, 'domain_ready_at'); }
  }
  return ready;
}

// ── Mail ────────────────────────────────────────────────────────────────────
function returnAddress() {
  try { const a = JSON.parse(process.env.MAIL_FROM || ''); return a.companyName && a.addressLine1 && a.city && a.postalOrZip ? a : null; } catch { return null; }
}
export function mailBlockers(cfg) {
  const out = [];
  if (cfg.mail_enabled !== true) out.push('Mailing is switched off (mail_enabled).');
  if (!stripeLive()) out.push('Stripe is not live, so nobody could pay.');
  if (!/^live_/.test(process.env.POSTGRID_API_KEY || '')) out.push('No live PostGrid key.');
  if (!returnAddress()) out.push('No return address (MAIL_FROM).');
  if (!(Number(cfg.mail_piece_cents) > 0)) out.push('Price per piece is not set.');
  if (!(Number(cfg.mail_cap_cents) > 0)) out.push('No spending cap is set.');
  return out;
}
export const mailSpent = async () => (await db.select('be_events', 'kind=eq.mail&select=cost_cents')).reduce((t, r) => t + r.cost_cents, 0);

async function mailOne(p, second, piece) {
  const column = second ? 'second_mailed_at' : 'mailed_at';
  if (!(await claim('prospects', p.id, column))) return false;
  // Money is counted before the request, so a lost reply can never overspend.
  const [ev] = await logEvent('mail', p.id, { second }, piece);
  const res = await fetch(`${POSTGRID_URL}/print-mail/v1/letters`, {
    method: 'POST',
    headers: { 'x-api-key': process.env.POSTGRID_API_KEY, 'Content-Type': 'application/json', 'Idempotency-Key': `be-${p.id}-${second ? 2 : 1}` },
    body: JSON.stringify({
      to: { ...(p.owner_name ? { firstName: p.owner_name } : { firstName: 'Owner' }), companyName: p.business_name, addressLine1: p.address1, city: p.city, provinceOrState: p.province || 'AB', postalOrZip: p.postal_code, countryCode: 'CA' },
      from: { countryCode: 'CA', ...returnAddress() },
      html: await letterHtml(p, second), color: true, doubleSided: true, addressPlacement: 'top_first_page', size: 'us_letter',
      description: `BE ${second ? 'second' : 'first'} ${p.code}`,
    }),
  });
  if (res.ok) {
    if (!second) await db.update('prospects', `id=eq.${p.id}`, { status: 'mailed', expires_at: new Date(Date.now() + 75 * DAY).toISOString() });
    return true;
  }
  const why = `${res.status} ${(await res.text()).slice(0, 200)}`;
  if (res.status >= 400 && res.status < 500) { // refused outright: nothing printed, so give the money back
    await db.remove('be_events', `id=eq.${ev.id}`);
    await db.update('prospects', `id=eq.${p.id}`, second ? { second_mailed_at: null } : { status: 'hold', mailed_at: null });
  }
  await logEvent('mail_failed', p.id, { why });
  throw new Error(`mail to ${p.business_name}: ${why}`);
}

export async function runMail() {
  const cfg = await settings();
  if (mailBlockers(cfg).length) return { mailed: 0, blocked: true, errors: [] };
  const piece = Number(cfg.mail_piece_cents); const cap = Number(cfg.mail_cap_cents);
  const batch = Math.min(Number(cfg.mail_batch) || 5, 10);
  let left = Math.floor((cap - await mailSpent()) / piece);
  const good = 'address1=not.is.null&postal_code=not.is.null&source=eq.mail';
  const again = await db.select('prospects', `status=eq.mailed&first_scan_at=not.is.null&second_mailed_at=is.null&mailed_at=lte.${ago(new Date(), 14)}&${good}&select=*&order=first_scan_at.asc&limit=5`);
  const fresh = await db.select('prospects', `status=eq.queued&mailed_at=is.null&${good}&select=*&order=batch.asc,created_at.asc&limit=${batch}`);
  let mailed = 0; const errors = [];
  for (const [p, second] of [...again.map((p) => [p, true]), ...fresh.map((p) => [p, false])]) {
    if (left < 1) { errors.push('Mail spending cap reached. Nothing more goes out until you raise it.'); break; }
    try { if (await mailOne(p, second, piece)) { mailed += 1; left -= 1; } } catch (e) {
      errors.push(e.message);
      if (errors.length >= 2) break; // something is wrong with the account, stop
    }
  }
  return { mailed, errors };
}

// ── Report ──────────────────────────────────────────────────────────────────
const dollars = (c) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: c % 100 ? 2 : 0 })}`;
export async function report() {
  const cfg = await settings();
  const people = await db.select('prospects', 'select=business_name,status,source,first_scan_at,scan_count,mailed_at&limit=1000');
  const orders = await db.select('orders', 'livemode=is.true&select=id,amount_cents,refunded_at,domain_wanted&limit=1000');
  const sites = await db.select('sites', 'status=eq.live&select=id,order_id,data,domain,domain_ready_at,transfer_to&limit=1000');
  const week = ago(new Date(), 7);
  const recent = await db.select('be_events', `created_at=gte.${week}&select=kind&limit=1000`);
  const web = people.filter((p) => p.source === 'web');
  const n = (k) => recent.filter((e) => e.kind === k).length;
  const mail = people.filter((p) => p.source === 'mail'); const live = new Set(orders.map((o) => o.id));
  const todo = [];
  for (const s of sites.filter((x) => live.has(x.order_id))) {
    const want = orders.find((o) => o.id === s.order_id).domain_wanted;
    if (!s.domain && want) todo.push(`Buy ${want} for ${s.data.name}, then tap: ${ownerLink(s.id)}`);
    else if (s.domain && !s.domain_ready_at) todo.push(`Connect ${s.domain} for ${s.data.name} (say "connect ${s.domain}" to Claude).`);
    else if (s.domain_ready_at && s.transfer_to) todo.push(`Push ${s.domain} to Porkbun user ${s.transfer_to}, if you have not already.`);
  }
  const queued = mail.filter((p) => p.status === 'queued').length;
  if (queued < 5) todo.push(`Only ${queued} prospects are left to mail. Ask Claude for more.`);
  if (!mailAddress(cfg)) todo.push('Give Claude the PO box address. Until then no follow-up emails go out, to customers or leads.');
  else if (!leadEmailsOn(cfg)) todo.push('Approve the wording of the lead emails. They are switched off until you do.');
  const blockers = mailBlockers(cfg);
  const text = [
    'LAST 7 DAYS', `Cards mailed: ${n('mail')}`, `First-time scans: ${n('first_scan')}`, `Previews made on the site: ${n('web_preview')}`,
    `Checkouts started: ${n('checkout_started')}`, `Sales: ${n('sale')}`, `Take-downs: ${n('optout')}`, '',
    'ALL TIME', `Mailed ${mail.filter((p) => p.mailed_at).length}, scanned ${mail.filter((p) => p.first_scan_at).length}, sold ${orders.length} for ${dollars(orders.reduce((t, o) => t + o.amount_cents, 0))}`,
    `Mail spend: ${dollars(await mailSpent())} of ${dollars(Number(cfg.mail_cap_cents) || 0)} cap`, `Waiting to be mailed: ${queued}`, '',
    'SCANNED, NOT SOLD', ...(mail.filter((p) => p.first_scan_at && p.status === 'mailed').map((p) => `${p.business_name} (${p.scan_count})`)), '',
    `WEBSITE LEADS (${web.length} so far)`, `See them all: ${leadsLink()}`, '',
    'YOURS TO DO', ...(todo.length ? todo : ['Nothing.']), '',
    ...(blockers.length ? ['WHY NO MAIL IS GOING OUT', ...blockers] : []),
  ].join('\n');
  return { text, todo, sold: orders.length };
}

export async function daily(now = new Date()) {
  const errors = []; const out = {};
  const step = async (name, fn) => { try { out[name] = await fn(); } catch (e) { console.error(name, e.message); errors.push(`${name}: ${e.message}`); } };
  const day = new Intl.DateTimeFormat('en-CA', { weekday: 'short', timeZone: 'America/Edmonton' }).format(now).replace('.', '');
  await step('followUps', () => followUps(now));
  await step('nudges', () => nudges(now));
  await step('domains', checkDomains);
  if (day === 'Tue') await step('mail', async () => { const r = await runMail(); errors.push(...r.errors); return r.mailed; });
  if (day === 'Mon') await step('report', async () => { await sendEmail({ to: OWNER_EMAIL, subject: '[BE weekly] Blatant Engagement', text: (await report()).text }); return true; });
  if (errors.length) await tellBrad(`Blatant Engagement needs a look:\n${errors.join('\n')}`);
  return { ...out, errors };
}
