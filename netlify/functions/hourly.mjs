// Safety net: any paid order that did not finish setting up gets finished here.
import { stripe, checkoutOpen, tellBrad, logEvent, db } from '../../lib/core.mjs';
import { fulfil } from '../../lib/fulfil.mjs';
export async function sweep() {
  if (!checkoutOpen()) return { checked: 0 };
  const since = Math.floor(Date.now() / 1000) - 3 * 86400;
  const list = await stripe('GET', `checkout/sessions?limit=100&status=complete&created[gte]=${since}`);
  let failed = 0;
  for (const s of list.data || []) {
    if (s.metadata?.flow !== 'site') continue;
    const done = await db.one('orders', `stripe_session_id=eq.${s.id}&confirm_sent_at=not.is.null&brad_told_at=not.is.null&client_id=not.is.null&select=id`);
    if (done) continue;
    try { await fulfil(s); } catch (e) {
      failed += 1; console.error('sweep', s.id, e.message);
      await logEvent('fulfil_failed', s.id, { error: e.message.slice(0, 200) });
      await tellBrad(`A paid order did not finish setting up: ${s.id}\n${e.message.slice(0, 200)}\nIt retries every hour.`);
    }
  }
  return { checked: (list.data || []).length, failed };
}
export default async () => { console.log('sweep', JSON.stringify(await sweep())); };
export const config = { schedule: '12 * * * *' };
