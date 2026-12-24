import { db, page, NOINDEX, isUuid, clean, esc } from '../../lib/core.mjs';
import { ownerOk } from '../../lib/owner.mjs';
import { shell, notice } from '../../lib/shell.mjs';
export default async (req, context) => {
  const { id, sig } = context.params;
  if (!isUuid(id) || !ownerOk(id, sig)) return page(404, notice('Not found', 'That link is not valid.'), NOINDEX);
  const site = await db.one('sites', `id=eq.${id}&select=*`);
  if (!site) return page(404, notice('Not found', 'That site is gone.'), NOINDEX);
  const order = await db.one('orders', `id=eq.${site.order_id}&select=domain_wanted,package,created_at`);
  let msg = '';
  if (req.method === 'POST') {
    const d = clean(new URLSearchParams(await req.text()).get('domain'), 80).toLowerCase().replace(/^www\./, '');
    if (!/^[a-z0-9][a-z0-9-]{0,61}\.(com|ca|net|org)$/.test(d)) msg = 'That does not look like a domain.';
    else { await db.update('sites', `id=eq.${id}`, { domain: d, domain_ready_at: null }); site.domain = d; msg = 'Saved. It gets checked every day, and the client is emailed when it works.'; }
  }
  const want = site.domain || order.domain_wanted || '';
  return page(200, shell('Domain step', `<h1>${esc(site.data.name)}</h1><p>They asked for: <b>${esc(order.domain_wanted || 'nothing yet')}</b></p>
${want ? `<p><a class="b" href="https://porkbun.com/checkout/search?q=${encodeURIComponent(want)}" target="_blank" rel="noopener">Check and buy at Porkbun</a></p>` : ''}
<form method="post" style="margin-top:22px"><label>Domain you bought<input name="domain" value="${esc(want)}" required></label><button>I bought it</button></form><p role="status" style="margin-top:12px">${esc(msg)}</p>
<h2>Then connect it</h2><p>Add the domain as an alias on the blatantengagement project in Netlify, and set the DNS records Netlify shows at Porkbun. Claude can do this part: say "connect ${esc(want || 'the domain')}".</p>
${site.transfer_to ? `<h2>Hand it over</h2><p>Push it to the client's Porkbun username: <b>${esc(site.transfer_to)}</b></p>` : ''}`), { ...NOINDEX, 'Referrer-Policy': 'no-referrer' });
};
export const config = { path: '/owner/:id/:sig', method: ['GET', 'POST'] };
