// Brad's private list of everyone who made a preview on the site.
import { page, esc, NOINDEX } from '../../lib/core.mjs';
import { leadList, signedOk } from '../../lib/leads.mjs';
import { shell, notice } from '../../lib/shell.mjs';
const H = { ...NOINDEX, 'Referrer-Policy': 'no-referrer' };
export default async (req, context) => {
  if (!signedOk('leads', context.params.sig)) return page(404, notice('Not found', 'That link is not valid.'), H);
  const list = await leadList(); const n = (s) => list.filter((l) => l.stage === s).length;
  const when = (d) => new Date(d).toLocaleString('en-CA', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Edmonton' });
  return page(200, shell('Website leads', `<h1>Website leads</h1><p>Last 60 days: <b>${list.length}</b> previews, <b>${n('Opened the payment page') + n('Bought')}</b> reached payment, <b>${n('Bought')}</b> bought.</p>
<p class="m">Our ads promise no sales calls. The phone number is the one they want on their site.</p>
${list.map((l) => `<div class="k"><div class="t"><span>${esc(l.business_name)}</span></div><p><b>${l.stage}</b><br>${esc(l.services.join(', '))}${l.city ? `<br>${esc(l.city)}` : ''}${l.phone ? `<br>${esc(l.phone)}` : ''}${l.contact_email ? `<br>${esc(l.contact_email)}${l.optin_at ? ' (reminders OK)' : ' (link only, no reminders)'}` : ''}</p><p class="m">${when(l.created_at)} ${l.keyword ? `from an ad for "${esc(l.keyword)}".` : 'not from an ad.'} <a href="/p/${esc(l.code)}?me=1">See the preview</a></p></div>`).join('') || '<p>Nobody yet.</p>'}`), H);
};
export const config = { path: '/leads/:sig', method: 'GET' };
