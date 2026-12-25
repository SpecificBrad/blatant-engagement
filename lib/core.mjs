// Shared helpers for the northern Alberta sales engine.
import { randomBytes } from 'node:crypto';

export const SITE_URL = 'https://blatantengagement.com';
export const SUPABASE_URL = process.env.BE_SUPABASE_URL || 'https://tnytkvmfswpupxtlnaad.supabase.co';
export const STRIPE_URL = process.env.BE_STRIPE_URL || 'https://api.stripe.com';
export const RESEND_URL = process.env.BE_RESEND_URL || 'https://api.resend.com';
export const POSTGRID_URL = process.env.BE_POSTGRID_URL || 'https://api.postgrid.com';
export const TELEGRAM_URL = process.env.BE_TELEGRAM_URL || 'https://api.telegram.org';
export const OWNER_EMAIL = 'goblackcar@gmail.com';
export const FROM = 'Blatant Engagement <hello@blatantengagement.com>';
const TELEGRAM_CHAT_ID = '6193238817';

export const PACKAGES = {
  one: { cents: 70000, pages: 1, label: 'One-page website', price: '$700' },
  four: { cents: 120000, pages: 4, label: 'Four-page website', price: '$1,200' },
};

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const clean = (v, max = 200) => String(v ?? '')
  .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, ' ').trim().slice(0, max);

export const isEmail = (v) => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(v || '') && v.length <= 200;

// No 0/o/1/l/i, so a code can be typed off paper.
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
export function newCode(len = 8) {
  let out = '';
  while (out.length < len) for (const b of randomBytes(len * 2)) {
    if (b < 248 && out.length < len) out += ALPHABET[b % 31];
  }
  return out;
}
export const newToken = () => randomBytes(24).toString('hex');
export const isCode = (v) => /^[a-z0-9]{8,12}$/.test(v || '');
export const isToken = (v) => /^[a-f0-9]{48}$/.test(v || '');
export const isUuid = (v) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(v || '');

export const slugify = (v) => String(v || '').toLowerCase().normalize('NFKD')
  .replace(/&/g, ' and ').replace(/['’.]/g, '').replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '').replace(/-(ltd|limited|inc|corp)$/, '').slice(0, 40) || 'site';

// ── Database ────────────────────────────────────────────────────────────────
async function rest(method, path, body, prefer) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error('SUPABASE_SERVICE_ROLE_KEY not set');
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json',
      Prefer: prefer || 'return=representation',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`db ${method} ${path.split('?')[0]} ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  return text ? JSON.parse(text) : [];
}
export const q = encodeURIComponent;
export const db = {
  select: (table, query) => rest('GET', `${table}?${query}`),
  one: async (table, query) => (await rest('GET', `${table}?${query}&limit=1`))[0] || null,
  insert: (table, row) => rest('POST', table, row),
  // Returns [] when a row with the same unique key already exists.
  insertIfNew: (table, row, conflict) => rest('POST', `${table}?on_conflict=${conflict}`, row,
    'resolution=ignore-duplicates,return=representation'),
  update: (table, query, patch) => rest('PATCH', `${table}?${query}`, patch),
  remove: (table, query) => rest('DELETE', `${table}?${query}`),
};

export const logEvent = (kind, ref, detail = {}, cost_cents = 0) =>
  db.insert('be_events', { kind, ref: ref ? String(ref) : null, detail, cost_cents });

export async function settings() {
  const out = {};
  for (const r of await db.select('be_settings', 'select=key,value')) out[r.key] = r.value;
  return out;
}

// Sets a timestamp column only if it is still empty. True for exactly one
// caller, so two overlapping runs can never send the same message twice.
export async function claim(table, id, column) {
  const rows = await db.update(table, `id=eq.${id}&${column}=is.null`, { [column]: new Date().toISOString() });
  return rows.length === 1;
}
export const unclaim = (table, id, column) => db.update(table, `id=eq.${id}`, { [column]: null });

// ── Messages ────────────────────────────────────────────────────────────────
export async function sendEmail({ to, subject, text, replyTo, stop }) {
  const key = process.env.RESEND_API_KEY;
  if (!key) throw new Error('RESEND_API_KEY not set');
  const res = await fetch(`${RESEND_URL}/emails`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: FROM, to, subject: clean(subject, 180), text, ...(replyTo ? { reply_to: replyTo } : {}), ...(stop ? { headers: { 'List-Unsubscribe': `<${stop}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } } : {}) }),
  });
  if (!res.ok) throw new Error(`email ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

export async function tellBrad(text, quiet = false) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return false;
  try {
    const res = await fetch(`${TELEGRAM_URL}/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: text.slice(0, 3500), disable_notification: quiet }), signal: AbortSignal.timeout(5000),
    });
    return res.ok;
  } catch { return false; }
}

// ── Stripe ──────────────────────────────────────────────────────────────────
export const stripeLive = () => /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '');
// A test key on the public site would take an order and no money, so checkout
// stays shut until the key is live. Tests set BE_ALLOW_TEST_CHECKOUT.
export const checkoutOpen = () => stripeLive()
  || (process.env.BE_ALLOW_TEST_CHECKOUT === 'yes' && !!process.env.STRIPE_SECRET_KEY);

export async function stripe(method, path, params) {
  const res = await fetch(`${STRIPE_URL}/v1/${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}`,
      ...(params ? { 'Content-Type': 'application/x-www-form-urlencoded' } : {}),
    },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`stripe ${path.split('?')[0]} ${res.status}: ${data?.error?.message || ''}`.slice(0, 250));
  return data;
}

// ── Responses ───────────────────────────────────────────────────────────────
export const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
});
export const page = (status, html, extra = {}) => new Response(html, {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
});
export const NOINDEX = { 'X-Robots-Tag': 'noindex, nofollow, noarchive' };

export async function readJson(req, maxBytes = 20000) {
  const text = await req.text();
  if (text.length > maxBytes) return null;
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? v : null; } catch { return null; }
}

// Only accept posts from our own pages (or a client's own domain for its form).
export function sameOrigin(req) {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  try { return new URL(origin).host === (req.headers.get('x-forwarded-host') || new URL(req.url).host); } catch { return false; }
}
