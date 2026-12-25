import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { world } from './world.mjs';

let w; const m = {};
const HOST = 'https://blatantengagement.com';
const F = '../netlify/functions/';
before(async () => {
  w = await world();
  for (const n of ['preview', 'preview-actions', 'thanks', 'site', 'photo', 'site-contact', 'start-site', 'edit-api', 'edit-page', 'owner', 'hourly', 'ads-results', 'email-link', 'stop', 'leads']) m[n] = (await import(`${F}${n}.mjs`));
  m.hook = (await import(`${F}stripe-webhook.js`)).handler;
  m.daily = await import('../lib/daily.mjs'); m.lead = await import('../lib/leads.mjs'); m.owner2 = await import('../lib/owner.mjs');
  m.edge = (await import('../netlify/edge-functions/custom-domain.js')).default;
});
after(() => w.close());
const post = (path, body, headers = {}) => new Request(HOST + path, { method: 'POST', headers: { origin: HOST, 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const get = (path) => new Request(HOST + path);
const act = (name, body, h) => m['preview-actions'].default(post(`/api/${name}`, body, h));
let n = 0;
async function prospect(over = {}) {
  n += 1; const code = `testcode${'abcdefghjkmnpqrstuvwxyz'[n % 23]}${'abcdefghjkmnpqrstuvwxyz'[Math.floor(n / 23)]}`;
  const r = { code, business_name: `Outfit ${n} Ltd`, city: 'Hythe', address1: `PO Box ${n}`, postal_code: 'T0H 2C0', phone: '780-555-0100', site_data: { name: `Outfit ${n} Ltd`, city: 'Hythe', phone: '780-555-0100', services: ['Hot shot service'] }, ...over };
  const k = Object.keys(r);
  return (await w.rows(`insert into prospects (${k}) values (${k.map((_, i) => `$${i + 1}`)}) returning *`, k.map((x) => (r[x] && typeof r[x] === 'object' ? JSON.stringify(r[x]) : r[x]))))[0];
}
async function buy(p, pkg = 'one') { const r = await act('checkout', { code: p.code, package: pkg }); assert.equal(r.status, 200); return (await r.json()).url.split('/').pop(); }
const signed = (obj, secret = 'whsec_test') => { const body = JSON.stringify(obj); const t = Math.floor(Date.now() / 1000); return { httpMethod: 'POST', body, headers: { 'stripe-signature': `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}` } }; };

test('preview shows a picture, escapes names, and hides when expired or opted out', async () => {
  const p = await prospect({ business_name: '<script>x</script> & Sons' });
  const r = await m.preview.default(get('/p/x'), { params: { code: p.code } }); const html = await r.text();
  assert.equal(r.status, 200); assert.ok(!html.includes('<script>x</script>')); assert.match(r.headers.get('x-robots-tag'), /noindex/);
  const svg = await m.preview.default(get('/p/x'), { params: { code: `${p.code}.svg` } }); assert.match(await svg.text(), /^<svg/);
  const old = await prospect({ expires_at: '2020-01-01' }); assert.equal((await m.preview.default(get('/p/x'), { params: { code: old.code } })).status, 404);
  assert.equal((await act('checkout', { code: old.code, package: 'one' })).status, 410);
  assert.equal((await act('optout', { code: p.code })).status, 200);
  assert.equal((await m.preview.default(get('/p/x'), { params: { code: p.code } })).status, 404);
  assert.equal((await act('checkout', { code: p.code, package: 'one' })).status, 404);
  assert.equal((await m.preview.default(get('/p/x'), { params: { code: "' or 1=1" } })).status, 404);
});

test('an odd name with characters outside the font still draws', async () => {
  const p = await prospect({ business_name: '北 Løken’s 🚚 Hauling', site_data: { name: '北 Løken’s 🚚 Hauling', services: ['Hot shot “fast”'] } });
  const r = await m.preview.default(get('/p/x'), { params: { code: `${p.code}.svg` } }); assert.equal(r.status, 200);
});

test('scans count, and other sites cannot post', async () => {
  const p = await prospect(); await act('scan', { code: p.code }); await act('scan', { code: p.code });
  assert.equal((await w.rows('select scan_count from prospects where id=$1', [p.id]))[0].scan_count, 2);
  assert.equal((await act('scan', { code: p.code }, { origin: 'https://evil.example' })).status, 403);
});

test('checkout uses our price, never the visitor\'s, and is shut on a test key', async () => {
  const p = await prospect(); await buy(p, 'four');
  assert.equal(w.created.at(-1)['line_items[0][price_data][unit_amount]'], '120000');
  assert.equal(w.created.at(-1)['payment_method_types[0]'], 'card');
  assert.equal(w.created.at(-1)['managed_payments[enabled]'], 'false');
  assert.equal((await act('checkout', { code: p.code, package: 'constructor' })).status, 400);
  process.env.STRIPE_SECRET_KEY = 'sk_test_x';
  assert.equal((await act('checkout', { code: p.code, package: 'one' })).status, 503);
  process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
});

test('one payment seen five ways at once makes one site, one client, one email', async () => {
  const p = await prospect(); const id = await buy(p); w.pay(id); const e0 = w.emails.length;
  const ev = { type: 'checkout.session.completed', data: { object: w.sessions[id] } };
  await Promise.allSettled([m.thanks.default(get(`/thanks?s=${id}`)), m.thanks.default(get(`/thanks?s=${id}`)), m.hook(signed(ev)), m.hook(signed(ev)), m.hourly.sweep()]);
  await m.hourly.sweep();
  const c = async (s) => Number((await w.rows(s, [p.id]))[0].c);
  assert.equal(await c('select count(*) c from orders where prospect_id=$1'), 1);
  assert.equal(await c('select count(*) c from sites s join orders o on o.id=s.order_id where o.prospect_id=$1'), 1);
  assert.equal(await c('select count(*) c from clients where business_name=(select business_name from prospects where id=$1)'), 1);
  assert.equal(await c('select count(*) c from transactions t join orders o on o.client_id=t.client_id where o.prospect_id=$1'), 1);
  assert.equal(w.emails.slice(e0).filter((x) => x.to === 'owner@example.com').length, 1);
  assert.equal(w.emails.slice(e0).filter((x) => x.subject.startsWith('[BE sale]')).length, 1);
  assert.equal((await act('checkout', { code: p.code, package: 'one' })).status, 409);
});

test('unpaid, wrong amount, wrong currency or test money never makes a site', async () => {
  const p = await prospect(); const id = await buy(p);
  await m.thanks.default(get(`/thanks?s=${id}`));
  for (const bad of [{ amount_total: 100 }, { currency: 'usd' }, { livemode: false }, { payment_status: 'unpaid' }]) {
    const keep = { ...w.sessions[id] }; w.pay(id, 'a@example.com', bad); await m.thanks.default(get(`/thanks?s=${id}`)); w.sessions[id] = keep;
  }
  assert.equal((await w.rows('select id from orders where prospect_id=$1', [p.id])).length, 0);
  assert.equal((await m.hook(signed({ type: 'checkout.session.completed', data: { object: w.sessions[id] } }, 'wrong'))).statusCode, 401);
});

test('email outage at the moment of sale is repaired by the hourly sweep', async () => {
  const p = await prospect(); const id = await buy(p); w.pay(id, 'late@example.com'); w.failEmail = 1;
  const r = await m.thanks.default(get(`/thanks?s=${id}`)); assert.match(await r.text(), /still being set up/);
  assert.equal(w.emails.filter((e) => e.to === 'late@example.com').length, 0);
  await m.hourly.sweep(); await m.hourly.sweep();
  assert.equal(w.emails.filter((e) => e.to === 'late@example.com').length, 1);
});

test('client edits, photos, domain and help; the site updates; bad input is refused', async () => {
  const p = await prospect(); const id = await buy(p, 'four'); w.pay(id, 'four@example.com'); await m.thanks.default(get(`/thanks?s=${id}`));
  const [s] = await w.rows('select s.* from sites s join orders o on o.id=s.order_id where o.prospect_id=$1', [p.id]);
  const api = (b, t = s.edit_token) => m['edit-api'].default(b ? post('/api/edit', b, { 'x-edit-token': t }) : new Request(`${HOST}/api/edit`, { headers: { 'x-edit-token': t } }));
  assert.equal((await api(null, 'f'.repeat(48))).status, 404); assert.equal((await api()).status, 200);
  assert.equal((await api({ action: 'save', data: { name: 'New "Name" <b>', email: 'jobs@example.com', phone: '780-555-0199', services: [{ name: 'Steaming', text: '<img src=x onerror=alert(1)>' }], equipment: [{ name: 'Unit 7', spec: '30 ton' }], safety: ['COR'], slug: 'hacked', pages: 99 } })).status, 200);
  const view = async (page) => (await m.site.default(get('/s/x'), { params: { slug: s.slug, page } }));
  const home = await (await view()).text(); assert.ok(home.includes('New &quot;Name&quot; &lt;b&gt;')); assert.ok(!home.includes('<img src=x'));
  assert.match(await (await view('equipment')).text(), /Unit 7/); assert.equal((await view('admin')).status, 404);
  const jpg = `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]).toString('base64')}`;
  const ph = await (await api({ action: 'photo', photo: jpg })).json(); assert.ok(ph.id);
  assert.equal((await m.photo.default(get('/x'), { params: { id: ph.id } })).status, 200);
  assert.equal((await api({ action: 'photo', photo: `data:image/jpeg;base64,${Buffer.from('<html><script>').toString('base64')}` })).status, 400);
  assert.equal((await api({ action: 'photo', photo: 'data:image/svg+xml;base64,AAAA' })).status, 400);
  assert.equal((await api({ action: 'domain', domain: 'https://www.New-Name.ca/', transfer_to: 'pat' })).status, 200);
  assert.equal((await w.rows('select domain_wanted from orders where prospect_id=$1', [p.id]))[0].domain_wanted, 'new-name.ca');
  assert.equal((await api({ action: 'domain', domain: 'bad domain' })).status, 400);
  await api({ action: 'help', message: 'Change the colour' }); assert.equal(w.emails.at(-1).to, 'goblackcar@gmail.com'); assert.equal(w.emails.at(-1).reply_to, 'four@example.com');
  // another client's token cannot remove this photo
  const p2 = await prospect(); const id2 = await buy(p2); w.pay(id2, 'z@example.com'); await m.thanks.default(get(`/thanks?s=${id2}`));
  const [s2] = await w.rows('select s.* from sites s join orders o on o.id=s.order_id where o.prospect_id=$1', [p2.id]);
  await api({ action: 'remove-photo', id: ph.id }, s2.edit_token); assert.equal((await w.rows('select id from site_photos where id=$1', [ph.id])).length, 1);
  // contact form reaches the client and caps out
  const form = (b) => m['site-contact'].default(post('/api/site-contact', { site: s.slug, name: 'Joe', reach: 'joe@example.com', message: 'Need steam', ...b }));
  assert.equal((await form()).status, 200); assert.equal(w.emails.at(-1).to, 'jobs@example.com');
  for (let i = 0; i < 19; i += 1) await form(); assert.equal((await form()).status, 429);
  // owner link: signed, records the domain
  const link = new URL(m.owner2.ownerLink(s.id)); const [, , oid, sig] = link.pathname.split('/');
  assert.equal((await m.owner.default(get(link.pathname), { params: { id: oid, sig: 'x' } })).status, 404);
  await m.owner.default(new Request(link, { method: 'POST', body: 'domain=new-name.ca' }), { params: { id: oid, sig } });
  assert.equal((await w.rows('select domain from sites where id=$1', [s.id]))[0].domain, 'new-name.ca');
  assert.equal((await m.site.default(get('/_h/x'), { params: { host: 'www.new-name.ca' } })).status, 200);
});

test('self-serve preview works and drops bots', async () => {
  const go = (b) => m['start-site'].default(post('/api/start', { name: 'Walk In Welding', services: 'Welding, Fabrication', city: 'Sexsmith', ts: Date.now() - 9000, ...b }));
  const r = await go(); assert.equal(r.status, 200); const { url } = await r.json();
  assert.equal((await m.preview.default(get(url), { params: { code: url.split('/').pop() } })).status, 200);
  assert.equal((await go({ website: 'spam' })).status, 400); assert.equal((await go({ ts: Date.now() })).status, 400); assert.equal((await go({ services: '' })).status, 400);
});

test('nothing is mailed until every switch is on, then batches stop at the cap', async () => {
  await w.rows("update prospects set status='hold' where status='queued'");
  const ps = []; for (let i = 0; i < 9; i += 1) ps.push(await prospect({ batch: 1 }));
  assert.equal((await m.daily.runMail()).mailed, 0); assert.equal(w.letters.length, 0);
  Object.assign(process.env, { POSTGRID_API_KEY: 'live_x', MAIL_FROM: JSON.stringify({ companyName: 'Blatant Engagement', addressLine1: 'PO Box 1', city: 'Grande Prairie', provinceOrState: 'AB', postalOrZip: 'T8V 0A0' }) });
  await w.rows("update be_settings set value='true' where key='mail_enabled'"); assert.equal((await m.daily.runMail()).mailed, 0); // no price, no cap
  await w.rows("update be_settings set value='250' where key='mail_piece_cents'"); await w.rows("update be_settings set value='1800' where key='mail_cap_cents'");
  process.env.STRIPE_SECRET_KEY = 'sk_test_x'; assert.equal((await m.daily.runMail()).mailed, 0); process.env.STRIPE_SECRET_KEY = 'sk_live_fake';
  assert.equal((await m.daily.runMail()).mailed, 5); assert.equal(w.letters.length, 5);
  assert.match(w.letters[0].html, /blatantengagement\.com\/p\/testcode/); assert.equal(w.letters[0].to.countryCode, 'CA');
  const r = await m.daily.runMail(); assert.equal(r.mailed, 2); assert.match(r.errors[0], /cap reached/); // 7 x 2.50 = 17.50 of 18.00
  assert.equal(await m.daily.mailSpent(), 1750); assert.equal(new Set(w.letters.map((l) => l.key)).size, 7);
});

test('a refused letter costs nothing and is held; a lost reply still counts as spent', async () => {
  await w.rows("update be_settings set value='3000' where key='mail_cap_cents'"); w.failMail = 1;
  const r = await m.daily.runMail(); assert.equal(r.errors.length, 1); assert.equal(r.mailed, 1); assert.equal(await m.daily.mailSpent(), 2000);
  assert.equal((await w.rows("select id from prospects where status='hold' and batch=1 and mailed_at is null")).length, 1);
  const p = await prospect({ batch: 2 }); w.dropMail = 1; await m.daily.runMail(); assert.equal(await m.daily.mailSpent(), 2250);
  await m.daily.runMail(); assert.equal(w.letters.filter((l) => l.description.endsWith(p.code)).length, 0); // never sent twice
});

test('scanned but unsold gets exactly one second card, after two weeks', async () => {
  const p = await prospect({ status: 'mailed', mailed_at: new Date(Date.now() - 20 * 864e5).toISOString(), first_scan_at: new Date().toISOString() });
  await m.daily.runMail(); await m.daily.runMail();
  assert.equal(w.letters.filter((l) => l.description === `BE second ${p.code}`).length, 1);
});

const set = (k, v) => w.rows('update be_settings set value=$2 where key=$1', [k, JSON.stringify(v)]);
test('no address on file means no follow-ups, to customers or leads', async () => {
  const p = await prospect(); const id = await buy(p); w.pay(id, 'noaddr@example.com'); await m.thanks.default(get(`/thanks?s=${id}`));
  assert.equal(await m.daily.followUps(new Date(Date.now() + 3 * 864e5)), 0); assert.equal(await m.lead.nudges(), 0);
  assert.equal(w.emails.filter((e) => e.to === 'noaddr@example.com').length, 1); // only the "your site is live" email
});

test('leads: alert, link by email, opt-in, reminders, limits and stopping', async () => {
  const at = (d) => new Date(Date.now() + d * 864e5); const to = (e) => w.emails.filter((x) => x.to === e);
  const make = async (name) => { const r = await m['start-site'].default(post('/api/start', { ts: Date.now() - 9000, name, services: 'Welding' })); return (await r.json()).url.split('/').pop(); };
  const link = (code, email, remind) => m['email-link'].default(post('/api/email-link', { code, email, remind }));
  const t0 = w.telegrams.length; const a = await make('Visit evil.example now'); assert.match(w.telegrams[t0], /New preview: Visit evil/);
  assert.equal((await link(a, 'a@example.com', true)).status, 503);
  await set('email_address', 'PO Box 1, Grande Prairie AB T8V 0A1'); assert.equal((await link(a, 'a@example.com', true)).status, 503);
  assert.ok(!(await (await m.preview.default(get('/p/x'), { params: { code: a } })).text()).includes('id="mail"'));
  await set('lead_emails_enabled', true);
  const html = await (await m.preview.default(get('/p/x'), { params: { code: a } })).text(); assert.ok(html.includes('id="mail"') && html.includes('PO Box 1') && !/name="remind"[^>]*checked/.test(html) && !html.includes('public listings'));
  w.failEmail = 1; assert.equal((await link(a, 'a@example.com', true)).status, 502); assert.equal((await link(a, 'a@example.com', true)).status, 200); assert.equal((await link(a, 'a@example.com', true)).status, 409);
  const [first] = to('a@example.com'); assert.match(first.text, /PO Box 1/); assert.match(first.text, /\/stop\/p\//); assert.ok(first.headers['List-Unsubscribe']); assert.ok(!(first.text + first.subject).includes('evil'));
  const b = await make('Link Only'); assert.equal((await link(b, 'b@example.com', false)).status, 200);
  const [row] = await w.rows('select * from prospects where code=$1', [a]); assert.equal(row.optin_text, m.lead.OPTIN_TEXT);
  await m.lead.nudges(at(1)); assert.equal(to('a@example.com').length, 1);
  await m.lead.nudges(at(2.1)); await m.lead.nudges(at(3)); assert.equal(to('a@example.com').length, 2);
  await m.lead.nudges(at(26)); await m.lead.nudges(at(27)); assert.equal(to('a@example.com').length, 3); assert.match(to('a@example.com')[2].subject, /comes down/);
  assert.equal(to('b@example.com').length, 1); // never opted in
  // stopping
  const c = await make('Stopper'); await link(c, 'c@example.com', true); const [, kind, id, sig] = /\/stop\/(\w)\/([^/]+)\/(\w+)/.exec(to('c@example.com')[0].text);
  const stop = (method, s = sig) => m.stop.default(new Request(HOST, { method }), { params: { kind, id, sig: s } });
  assert.equal((await stop('POST', 'x'.repeat(40))).status, 404); await stop('GET'); assert.equal(await m.lead.stopped('c@example.com'), false);
  await stop('POST'); await stop('POST'); await m.lead.nudges(at(2.1)); assert.equal(to('c@example.com').length, 1);
  assert.equal((await link(await make('Again'), 'C@example.com', true)).status, 409);
  // a buyer gets no more reminders
  const d = await make('Buyer Co'); await link(d, 'd@example.com', true); const [dp] = await w.rows('select * from prospects where code=$1', [d]); w.pay(await buy(dp), 'd@example.com'); await m.thanks.default(get(`/thanks?s=${Object.keys(w.sessions).at(-1)}`));
  const dn = to('d@example.com').length; await m.lead.nudges(at(2.1)); assert.equal(to('d@example.com').length, dn);
  // one address cannot be flooded
  const e = []; for (let i = 0; i < 4; i += 1) e.push((await link(await make(`F${i}`), 'f@example.com', false)).status); assert.deepEqual(e, [200, 200, 200, 429]);
  assert.equal((await m['email-link'].default(post('/api/email-link', { code: b, email: 'x@example.com' }, { origin: 'https://evil.example' }))).status, 403);
  // the list
  const sigL = m.lead.leadsLink().split('/').pop(); assert.equal((await m.leads.default(get('/x'), { params: { sig: 'no' } })).status, 404);
  const page = await (await m.leads.default(get('/x'), { params: { sig: sigL } })).text(); assert.match(page, /Buyer Co[\s\S]*?Bought/); assert.match(page, /Saw their preview/);
});

test('client follow-ups go once each, and stop for people who already edited', async () => {
  await set('email_address', 'PO Box 1, Grande Prairie AB T8V 0A1');
  const p = await prospect(); const id = await buy(p); w.pay(id, 'slow@example.com'); await m.thanks.default(get(`/thanks?s=${id}`));
  const mine = () => w.emails.filter((e) => e.to === 'slow@example.com').length; const at = (d) => new Date(Date.now() + d * 864e5);
  assert.equal(mine(), 1); await m.daily.followUps(at(1)); assert.equal(mine(), 1);
  await m.daily.followUps(at(3)); await m.daily.followUps(at(3)); assert.equal(mine(), 2);
  await w.rows('update sites set edited_at=now() where order_id=(select id from orders where prospect_id=$1)', [p.id]);
  await m.daily.followUps(at(7)); assert.equal(mine(), 2); await m.daily.followUps(at(15)); assert.equal(mine(), 3); await m.daily.followUps(at(36)); await m.daily.followUps(at(50)); assert.equal(mine(), 4);
});

test('ad results count previews, checkouts and sales by phrase, and need the token', async () => {
  const token = 'a'.repeat(40); const read = (t) => m['ads-results'].default(get('/x'), { params: { token: t } });
  assert.equal((await read('')).status, 404); await w.rows("update be_settings set value=$1 where key='ads_token'", [JSON.stringify(token)]);
  assert.equal((await read('b'.repeat(40))).status, 404);
  const start = async (name, ad) => { const r = await m['start-site'].default(post('/api/start', { ts: Date.now() - 9000, name, services: 'Hauling', ad })); assert.equal(r.status, 200); return { code: (await r.json()).url.split('/').pop() }; };
  const ad = { campaign: 'gp', keyword: 'website design grande prairie', ad: '1' };
  const p = await start('Ad One', ad); await start('Ad Two', ad); await start('No ad', null); await start('Odd ad', 'x');
  const id = await buy(p); w.pay(id); await m.thanks.default(get(`/thanks?s=${id}`));
  const r = await (await read(token)).json();
  assert.deepEqual(r.keywords, { 'website design grande prairie': { previews: 2, checkouts: 1, sales: 1, revenue_cents: 70000 } }); assert.equal(r.checkout_open, true);
  assert.ok(!JSON.stringify(r).includes('Ad One'));
});

test('weekly report builds and lists the domain to buy', async () => {
  const r = await m.daily.report(); assert.match(r.text, /Buy northline\.ca/); assert.match(r.text, /\/owner\//);
});

test('custom domains route to the client site and never expose our pages', async () => {
  const e = (u) => m.edge(new Request(u));
  assert.equal(await e('https://blatantengagement.com/'), undefined); assert.equal((await e('https://blatantengagement.com/_h/x')).status, 404);
  assert.equal((await e('https://new-name.ca/')).pathname, '/_h/new-name.ca'); assert.equal((await e('https://new-name.ca/contact')).pathname, '/_h/new-name.ca/contact');
  assert.equal((await e('https://new-name.ca/admin/index.html')).status, 404); assert.equal(await e('https://new-name.ca/api/site-contact'), undefined);
});

test('the public roles cannot read any of the new tables', async () => {
  for (const t of ['prospects', 'orders', 'sites', 'site_photos', 'be_settings', 'be_events', 'be_unsubscribes']) {
    const [r] = await w.rows(`select relrowsecurity r, has_table_privilege('anon', '${t}', 'select') a from pg_class where relname='${t}'`);
    assert.equal(r.r, true); assert.equal(r.a, false);
  }
});
