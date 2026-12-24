/* Runs every hour INSIDE the Google Ads account (Tools > Bulk actions > Scripts).
 *
 * 1. Stops the ads if the spending cap is reached, or the site or checkout is down.
 * 2. Writes a report file to one Drive folder. Claude's daily task reads it.
 * 3. Applies decisions Claude leaves in that folder, inside the limits below.
 *
 * It cannot change a budget, the area, the bidding type or the ads' wording,
 * and it never switches on a campaign that a person paused.
 * The copy in the ad account has the real values; this one has placeholders. */
const CFG = {
  CAMPAIGN: 'BE Northern Alberta Search',
  MAX_SPEND: 0, // whole campaign, CAD. 0 means "stay paused".
  MAX_CPC: 0, // highest bid it may ever set, CAD
  START: '2026-12-24',
  MAX_KEYWORDS: 40, MAX_NEW_PER_DAY: 3, MAX_ACTIONS: 15,
  OWNER: 'goblackcar@gmail.com',
  FOLDER_ID: 'FOLDER_ID',
  RESULTS_URL: 'https://blatantengagement.com/api/ads-results/TOKEN',
  PAGE_URL: 'https://blatantengagement.com/start/',
};
const REPORT = 'BE ads report.json';

function main() {
  const folder = DriveApp.getFolderById(CFG.FOLDER_ID);
  const file = ours(folder.getFilesByName(REPORT))[0] || null;
  const old = file ? JSON.parse(file.getBlob().getDataAsString()) : {};
  const state = old.state || { stopped: null, applied: [], added: {}, log: [] };
  const camp = first(AdsApp.campaigns().withCondition(`campaign.name = "${CFG.CAMPAIGN}"`).get());
  if (!camp) throw new Error(`No campaign named ${CFG.CAMPAIGN}`);

  const spent = total(`campaign.name = "${CFG.CAMPAIGN}"`);
  const site = checkSite();
  guard(camp, spent, site, state);
  applyDecisions(folder, camp, state);

  const out = JSON.stringify({ written: new Date().toISOString(), campaign: CFG.CAMPAIGN, enabled: camp.isEnabled(), spent, limits: { MAX_SPEND: CFG.MAX_SPEND, MAX_CPC: CFG.MAX_CPC }, site: site.results || site.problem, ...stats(), state }, null, 1);
  if (file) file.setContent(out); else folder.createFile(REPORT, out, 'application/json');
}

const first = (it) => (it.hasNext() ? it.next() : null);
function ours(it) { const out = []; while (it.hasNext()) { const f = it.next(); const o = f.getOwner(); if (o && o.getEmail() === CFG.OWNER) out.push(f); } return out; }
const today = () => Utilities.formatDate(new Date(), AdsApp.currentAccount().getTimeZone(), 'yyyy-MM-dd');
function rows(q) { const out = []; const it = AdsApp.search(q); while (it.hasNext()) out.push(it.next()); return out; }
function total(where) {
  return rows(`SELECT metrics.cost_micros FROM campaign WHERE ${where} AND segments.date BETWEEN "${CFG.START}" AND "${today()}"`)
    .reduce((t, r) => t + Number(r.metrics.costMicros || 0), 0) / 1e6;
}
function note(state, text, mail) {
  state.log = [`${new Date().toISOString()} ${text}`, ...state.log].slice(0, 60);
  if (mail) MailApp.sendEmail(CFG.OWNER, `[BE ads] ${mail}`, text);
}

function checkSite() {
  try {
    const p = UrlFetchApp.fetch(CFG.PAGE_URL, { muteHttpExceptions: true });
    if (p.getResponseCode() !== 200 || !p.getContentText().includes('data-start')) return { problem: `Landing page answered ${p.getResponseCode()}` };
    const r = UrlFetchApp.fetch(CFG.RESULTS_URL, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) return { problem: `Results page answered ${r.getResponseCode()}` };
    const results = JSON.parse(r.getContentText());
    return results.checkout_open ? { results } : { problem: 'Checkout is closed', results };
  } catch (e) { return { problem: `Site did not answer: ${e.message}` }; }
}

function guard(camp, spent, site, state) {
  if (!(spent < CFG.MAX_SPEND)) {
    if (camp.isEnabled()) { camp.pause(); note(state, `Spent $${spent.toFixed(2)} of the $${CFG.MAX_SPEND} limit. The ads are off and stay off until you raise it.`, 'Spending limit reached, ads stopped'); }
    state.stopped = 'cap'; state.misses = 0; return;
  }
  if (site.problem) {
    state.misses = (state.misses || 0) + 1; // two hourly misses in a row, not one blip
    if (state.misses >= 2 && camp.isEnabled()) { camp.pause(); state.stopped = 'site'; note(state, `${site.problem}. Ads paused so clicks are not wasted. They restart by themselves when the site is back.`, 'Site problem, ads paused'); }
    return;
  }
  state.misses = 0;
  // Only undo our own pause for a site fault. Anything a person paused stays paused.
  if (state.stopped === 'site' && camp.isPaused()) { camp.enable(); note(state, 'The site is back, so the ads are on again.', 'Ads restarted'); }
  if (state.stopped === 'site' || camp.isEnabled()) state.stopped = null;
}

function applyDecisions(folder, camp, state) {
  const files = ours(folder.getFiles()).filter((f) => f.getName().startsWith('BE ads decisions') && !state.applied.includes(f.getId())
    && Date.now() - f.getDateCreated().getTime() < 2 * 864e5).sort((a, b) => a.getDateCreated() - b.getDateCreated());
  for (const f of files) {
    state.applied = [f.getId(), ...state.applied].slice(0, 200);
    let list; try { list = JSON.parse(f.getBlob().getDataAsString()).actions; } catch (e) { list = null; }
    if (!Array.isArray(list)) { note(state, `Could not read ${f.getName()}`); continue; }
    for (const a of list.slice(0, CFG.MAX_ACTIONS)) {
      let r; try { r = act(a, camp, state); } catch (e) { r = `failed: ${e.message}`; }
      note(state, `${a.do} ${a.text || a.id || ''}: ${r}`);
    }
  }
}

const plain = (t) => String(t || '').toLowerCase().replace(/["[\]+]/g, '').replace(/\s+/g, ' ').trim();
const okText = (t) => /^[a-z0-9&'. -]{2,60}$/.test(t) && t.split(' ').length <= 8;
const okBid = (n) => typeof n === 'number' && n >= 0.1 && n <= CFG.MAX_CPC;
const wrap = (t, m) => ({ EXACT: `[${t}]`, PHRASE: `"${t}"` }[m] || null);
function keywords(text, match) {
  const out = []; const it = AdsApp.keywords().withCondition(`campaign.name = "${CFG.CAMPAIGN}"`).get();
  while (it.hasNext()) { const k = it.next(); if ((!text || plain(k.getText()) === text) && (!match || k.getMatchType() === match)) out.push(k); }
  return out;
}

function act(a, camp, state) {
  const text = plain(a.text);
  if (a.do === 'pause_campaign') { camp.pause(); return 'paused'; }
  if (a.do === 'pause_ad') {
    const it = AdsApp.ads().withCondition(`campaign.name = "${CFG.CAMPAIGN}"`).withCondition('ad_group_ad.status = ENABLED').get(); const ads = [];
    while (it.hasNext()) ads.push(it.next());
    const ad = ads.find((x) => String(x.getId()) === String(a.id));
    if (!ad) return 'refused: no such running ad';
    if (ads.length < 2) return 'refused: it is the only running ad';
    ad.pause(); return 'paused';
  }
  if (!okText(text)) return 'refused: bad text';
  if (a.do === 'add_negative') {
    const words = text.split(' ');
    if (keywords().some((k) => k.isEnabled() && (` ${plain(k.getText())} `).includes(` ${text} `))) return 'refused: it would block one of our own phrases';
    camp.createNegativeKeyword(words.length === 1 ? text : `"${text}"`); return 'blocked';
  }
  if (a.do === 'add_keyword') {
    const d = today(); const done = state.added[d] || 0; const kw = wrap(text, a.match);
    if (!kw) return 'refused: exact or phrase only';
    if (!okBid(a.bid)) return 'refused: bid is over the limit';
    if (done >= CFG.MAX_NEW_PER_DAY || keywords().length >= CFG.MAX_KEYWORDS) return 'refused: too many phrases';
    if (keywords(text, a.match).length) return 'refused: already there';
    const it = camp.adGroups().get(); let group = null;
    while (it.hasNext()) { const g = it.next(); if (!a.group || g.getName() === a.group) { group = g; break; } }
    if (!group) return 'refused: no such ad group';
    const op = group.newKeywordBuilder().withText(kw).withCpc(a.bid).build();
    if (!op.isSuccessful()) return `failed: ${op.getErrors().join('; ')}`;
    state.added = { [d]: done + 1 }; return 'added';
  }
  const found = keywords(text, a.match);
  if (!['pause_keyword', 'enable_keyword', 'set_bid'].includes(a.do)) return 'refused: not an allowed action';
  if (!found.length) return 'refused: no such phrase';
  if (a.do === 'pause_keyword') { found.forEach((k) => k.pause()); return 'paused'; }
  if (a.do === 'enable_keyword') { found.forEach((k) => k.enable()); return 'on'; }
  if (!okBid(a.bid)) return 'refused: bid is over the limit';
  found.forEach((k) => k.bidding().setCpc(a.bid)); return `bid $${a.bid}`;
}

function stats() {
  const by = `campaign.name = "${CFG.CAMPAIGN}"`; const range = `segments.date BETWEEN "${CFG.START}" AND "${today()}"`;
  const m = (r) => ({ impressions: Number(r.metrics.impressions || 0), clicks: Number(r.metrics.clicks || 0), cost: Number(r.metrics.costMicros || 0) / 1e6 });
  return {
    days: rows(`SELECT segments.date, metrics.impressions, metrics.clicks, metrics.cost_micros FROM campaign WHERE ${by} AND segments.date DURING LAST_14_DAYS ORDER BY segments.date`).map((r) => ({ date: r.segments.date, ...m(r) })),
    keywords: rows(`SELECT ad_group.name, ad_group_criterion.keyword.text, ad_group_criterion.keyword.match_type, ad_group_criterion.status, ad_group_criterion.system_serving_status, ad_group_criterion.effective_cpc_bid_micros, metrics.impressions, metrics.clicks, metrics.cost_micros FROM keyword_view WHERE ${by} AND ${range}`)
      .map((r) => ({ group: r.adGroup.name, text: r.adGroupCriterion.keyword.text, match: r.adGroupCriterion.keyword.matchType, status: r.adGroupCriterion.status, serving: r.adGroupCriterion.systemServingStatus, bid: Number(r.adGroupCriterion.effectiveCpcBidMicros || 0) / 1e6, ...m(r) })),
    searches: rows(`SELECT search_term_view.search_term, search_term_view.status, metrics.impressions, metrics.clicks, metrics.cost_micros FROM search_term_view WHERE ${by} AND ${range} ORDER BY metrics.impressions DESC LIMIT 200`)
      .map((r) => ({ search: r.searchTermView.searchTerm, status: r.searchTermView.status, ...m(r) })),
    ads: rows(`SELECT ad_group_ad.ad.id, ad_group_ad.status, ad_group_ad.policy_summary.approval_status, metrics.impressions, metrics.clicks, metrics.cost_micros FROM ad_group_ad WHERE ${by} AND ${range}`)
      .map((r) => ({ id: String(r.adGroupAd.ad.id), status: r.adGroupAd.status, approval: (r.adGroupAd.policySummary || {}).approvalStatus, ...m(r) })),
  };
}
