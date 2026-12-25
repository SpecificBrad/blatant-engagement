// A small stand-in for the outside world: real Postgres (PGlite) behind the
// slice of the Supabase REST API we use, plus fake Stripe, Resend, PostGrid
// and Telegram. Nothing here touches a live service.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

const OPS = { eq: '=', gte: '>=', lte: '<=', gt: '>', lt: '<' };
export async function world() {
  const pg = new PGlite();
  await pg.exec(`create role anon; create role authenticated;
    create table clients (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), name text not null, contact_name text, email text not null, phone text, slug text, portal_token uuid not null, status text not null, business_name text, package text, stage_updated_at timestamptz, lead_id bigint, price numeric, stripe_customer_id text, deposit_paid_at timestamptz, dev_start_at timestamptz, collateral_submitted_at timestamptz, agreement_status text, notes text, preview_url text, live_url text);
    create table transactions (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), client_id uuid not null, invoice_id uuid, amount numeric not null, type text not null, description text);`);
  const sql = readFileSync(new URL('../supabase/migration-2026-12-24-northern-ab.sql', import.meta.url), 'utf8');
  const sql2 = readFileSync(new URL('../supabase/migration-2026-12-24-leads.sql', import.meta.url), 'utf8');
  for (const x of [sql, sql, sql2, sql2]) await pg.exec(x); // must be safe to run twice

  const w = { pg, emails: [], telegrams: [], letters: [], sessions: {}, created: [], failEmail: 0, failMail: 0, dropMail: 0 };
  const where = (params, args) => {
    const parts = [];
    for (const [k, v] of params) {
      if (['select', 'order', 'limit', 'on_conflict'].includes(k)) continue;
      if (v === 'is.null') parts.push(`"${k}" is null`);
      else if (v === 'not.is.null') parts.push(`"${k}" is not null`);
      else if (v === 'is.true') parts.push(`"${k}" is true`);
      else {
        const [, op, val] = /^(\w+)\.(.*)$/s.exec(v); if (!OPS[op]) throw new Error(`filter ${v}`);
        args.push(val); parts.push(`"${k}" ${OPS[op]} $${args.length}`);
      }
    }
    return parts.length ? ` where ${parts.join(' and ')}` : '';
  };
  const bind = (v) => (v !== null && typeof v === 'object' ? JSON.stringify(v) : v);
  const server = createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const url = new URL(req.url, 'http://x');
    const send = (s, o) => { res.writeHead(s, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    try {
      if (url.pathname.startsWith('/rest/v1/')) {
        const t = `"${url.pathname.split('/')[3]}"`; const args = []; const p = url.searchParams;
        if (req.method === 'GET') {
          const cond = where(p, args); const order = p.get('order');
          const r = await pg.query(`select ${p.get('select') || '*'} from ${t}${cond}${order ? ` order by ${order.replace(/\.(asc|desc)/g, ' $1')}` : ''}${p.get('limit') ? ` limit ${Number(p.get('limit'))}` : ''}`, args);
          return send(200, r.rows);
        }
        if (req.method === 'POST') {
          const row = JSON.parse(body); const keys = Object.keys(row);
          const ignore = (req.headers.prefer || '').includes('ignore-duplicates');
          const r = await pg.query(`insert into ${t} (${keys.map((k) => `"${k}"`)}) values (${keys.map((_, i) => `$${i + 1}`)})${ignore ? ` on conflict (${p.get('on_conflict')}) do nothing` : ''} returning *`, keys.map((k) => bind(row[k])));
          return send(201, r.rows);
        }
        if (req.method === 'PATCH') {
          const row = JSON.parse(body); const keys = Object.keys(row); for (const k of keys) args.push(bind(row[k]));
          const cond = where(p, args); if (!cond) throw new Error('unfiltered update');
          return send(200, (await pg.query(`update ${t} set ${keys.map((k, i) => `"${k}"=$${i + 1}`)}${cond} returning *`, args)).rows);
        }
        if (req.method === 'DELETE') { const cond = where(p, args); if (!cond) throw new Error('unfiltered delete'); return send(200, (await pg.query(`delete from ${t}${cond} returning *`, args)).rows); }
      }
      if (url.pathname === '/v1/checkout/sessions' && req.method === 'POST') {
        const f = Object.fromEntries(new URLSearchParams(body)); w.created.push(f);
        const id = `cs_live_${'x'.repeat(20)}${w.created.length}`;
        w.sessions[id] = { id, status: 'open', payment_status: 'unpaid', livemode: true, currency: 'cad', amount_total: Number(f['line_items[0][price_data][unit_amount]']), metadata: { flow: f['metadata[flow]'], prospect_id: f['metadata[prospect_id]'], package: f['metadata[package]'] }, custom_fields: [] };
        return send(200, { id, url: `https://checkout.stripe.com/c/${id}` });
      }
      if (url.pathname === '/v1/checkout/sessions') return send(200, { data: Object.values(w.sessions).filter((s) => s.status === 'complete') });
      if (url.pathname.startsWith('/v1/checkout/sessions/')) { const s = w.sessions[url.pathname.split('/').pop()]; return s ? send(200, s) : send(404, { error: { message: 'none' } }); }
      if (url.pathname === '/emails') { if (w.failEmail > 0) { w.failEmail -= 1; return send(500, { e: 1 }); } w.emails.push(JSON.parse(body)); return send(200, { id: 'e' }); }
      if (url.pathname === '/print-mail/v1/letters') {
        if (w.dropMail > 0) { w.dropMail -= 1; return req.socket.destroy(); }
        if (w.failMail > 0) { w.failMail -= 1; return send(422, { error: 'bad address' }); }
        w.letters.push({ ...JSON.parse(body), key: req.headers['idempotency-key'] }); return send(200, { id: 'l' });
      }
      if (url.pathname.endsWith('/sendMessage')) { w.telegrams.push(JSON.parse(body).text); return send(200, { ok: true }); }
      return send(404, { error: url.pathname });
    } catch (e) { return send(400, { message: e.message }); }
  });
  await new Promise((r) => server.listen(0, r));
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const k of ['SUPABASE', 'STRIPE', 'RESEND', 'POSTGRID', 'TELEGRAM']) process.env[`BE_${k}_URL`] = base;
  Object.assign(process.env, { SUPABASE_SERVICE_ROLE_KEY: 'service', STRIPE_SECRET_KEY: 'sk_live_fake', RESEND_API_KEY: 'r', TELEGRAM_BOT_TOKEN: 't', STRIPE_WEBHOOK_SECRET: 'whsec_test', POSTGRID_API_KEY: '', MAIL_FROM: '' });
  w.pay = (id, email = 'owner@example.com', extra = {}) => Object.assign(w.sessions[id], { status: 'complete', payment_status: 'paid', customer_details: { email, name: 'Pat Owner', phone: '+17805550100' }, custom_fields: [{ key: 'domain', text: { value: 'northline.ca' } }], ...extra });
  w.rows = async (s, a) => (await pg.query(s, a)).rows;
  w.close = async () => { server.close(); server.closeAllConnections(); await pg.close(); };
  return w;
}
