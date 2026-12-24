import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SRC = readFileSync(new URL('../ads/monitor.js', import.meta.url), 'utf8');
const iter = (a) => { let i = 0; return { hasNext: () => i < a.length, next: () => a[i++] }; };
function account({ cap = 300, spent = 10, site = 200, open = true } = {}) {
  const w = { spent, site, open, mails: [], negatives: [], files: [], on: true };
  const kw = (t, m, on = true) => { const k = { t, m, on, bid: 2, getText: () => t, getMatchType: () => m, isEnabled: () => k.on, pause: () => { k.on = false; }, enable: () => { k.on = true; }, bidding: () => ({ setCpc: (n) => { k.bid = n; } }) }; return k; };
  w.kws = [kw('"website design grande prairie"', 'PHRASE'), kw('[small business website]', 'EXACT')];
  w.ads = [{ id: 1, on: true }, { id: 2, on: true }].map((a) => Object.assign(a, { getId: () => a.id, pause: () => { a.on = false; } }));
  const group = { getName: () => 'Main', newKeywordBuilder: () => { const b = { withText: (t) => { b.t = t; return b; }, withCpc: (n) => { b.n = n; return b; }, build: () => { const k = kw(b.t, b.t[0] === '[' ? 'EXACT' : 'PHRASE'); k.bid = b.n; w.kws.push(k); return { isSuccessful: () => true }; } }; return b; } };
  const camp = { isEnabled: () => w.on, isPaused: () => !w.on, pause: () => { w.on = false; }, enable: () => { w.on = true; }, createNegativeKeyword: (t) => w.negatives.push(t), adGroups: () => ({ get: () => iter([group]) }) };
  const sel = (f) => { const s = { withCondition: () => s, get: () => iter(f()) }; return s; };
  let ids = 0;
  w.file = (name, content, owner = 'goblackcar@gmail.com', age = 0) => { const f = { id: `f${ids += 1}`, content, getId: () => f.id, getName: () => name, getOwner: () => ({ getEmail: () => owner }), getDateCreated: () => new Date(Date.now() - age * 864e5), getBlob: () => ({ getDataAsString: () => f.content }), setContent: (c) => { f.content = c; } }; w.files.push(f); return f; };
  const folder = { getFilesByName: (n) => iter(w.files.filter((f) => f.getName() === n)), getFiles: () => iter([...w.files]), createFile: (n, c) => w.file(n, c) };
  const ctx = vm.createContext({ console,
    AdsApp: { campaigns: () => sel(() => [camp]), keywords: () => sel(() => w.kws), ads: () => sel(() => w.ads.filter((a) => a.on)), currentAccount: () => ({ getTimeZone: () => 'America/Edmonton' }),
      search: (q) => iter(/^SELECT metrics.cost_micros FROM campaign/.test(q) ? [{ metrics: { costMicros: w.spent * 1e6 } }] : []) },
    DriveApp: { getFolderById: () => folder }, MailApp: { sendEmail: (to, s, t) => w.mails.push({ to, s, t }) }, Utilities: { formatDate: (d) => d.toISOString().slice(0, 10) },
    UrlFetchApp: { fetch: (u) => ({ getResponseCode: () => w.site, getContentText: () => (u.includes('/api/') ? JSON.stringify({ checkout_open: w.open }) : '<form data-start>') }) },
  });
  vm.runInContext(SRC.replace('MAX_SPEND: 0', `MAX_SPEND: ${cap}`).replace('MAX_CPC: 0', 'MAX_CPC: 5'), ctx);
  w.run = () => { vm.runInContext('main()', ctx); return JSON.parse(w.files.find((f) => f.getName() === 'BE ads report.json').content); };
  w.decide = (...actions) => w.file('BE ads decisions x', JSON.stringify({ actions }));
  return w;
}

test('ads: stops at the cap, mails once, and never restarts by itself', () => {
  const w = account({ spent: 300 }); w.run(); w.run(); assert.equal(w.on, false); assert.equal(w.mails.length, 1);
  w.spent = 299; w.run(); assert.equal(w.on, false);
  const z = account({ cap: 0, spent: 0 }); z.run(); assert.equal(z.on, false);
});
test('ads: one site blip is ignored, two pause it, and it comes back by itself', () => {
  const w = account(); w.site = 500; w.run(); assert.equal(w.on, true); w.run(); assert.equal(w.on, false);
  w.site = 200; w.run(); assert.equal(w.on, true); w.open = false; w.run(); w.run(); assert.equal(w.on, false);
});
test('ads: a campaign a person paused stays paused', () => {
  const w = account(); w.run(); w.on = false; w.run(); w.site = 500; w.run(); w.run(); w.site = 200; w.run(); assert.equal(w.on, false);
});
test('ads: applies allowed decisions once, and refuses the rest', () => {
  const w = account();
  w.decide({ do: 'add_negative', text: 'free' }, { do: 'add_negative', text: 'web design jobs' }, { do: 'add_negative', text: 'grande prairie' },
    { do: 'set_bid', text: 'small business website', match: 'EXACT', bid: 4 }, { do: 'set_bid', text: 'small business website', match: 'EXACT', bid: 50 },
    { do: 'set_budget', text: 'x1', amount: 9999 }, { do: 'pause_keyword', text: 'website design grande prairie' }, { do: 'pause_ad', id: 1 }, { do: 'pause_ad', id: 2 });
  const r = w.run(); w.run();
  assert.deepEqual(w.negatives, ['free', '"web design jobs"']); assert.equal(w.kws[1].bid, 4); assert.equal(w.kws[0].on, false);
  assert.deepEqual(w.ads.map((a) => a.on), [false, true]); assert.ok(r.state.log.some((l) => /set_budget.*refused/.test(l)));
});
test('ads: new phrases are capped per day, by bid and by match type', () => {
  const w = account(); const add = (text, x = {}) => ({ do: 'add_keyword', text, match: 'PHRASE', bid: 3, ...x });
  w.decide(add('one site'), add('two site', { bid: 6 }), add('three site', { match: 'BROAD' }), add('four site'), add('five site'), add('six site')); w.run();
  assert.deepEqual(w.kws.slice(2).map((k) => k.t), ['"one site"', '"four site"', '"five site"']);
});
test('ads: files from someone else, old files and junk are ignored', () => {
  const w = account(); const bad = JSON.stringify({ actions: [{ do: 'pause_campaign' }] });
  w.file('BE ads decisions x', bad, 'stranger@example.com'); w.file('BE ads decisions y', bad, undefined, 3); w.file('BE ads decisions z', 'not json'); w.run();
  assert.equal(w.on, true);
});
