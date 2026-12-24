// What our ads actually produced, by the phrase we bid on. Counts only: no
// business names, contacts or click IDs leave the database.
import { db, checkoutOpen } from './core.mjs';

export async function adResults(days = 90) {
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const previews = await db.select('be_events', `kind=eq.web_preview&created_at=gte.${since}&select=ref,detail&order=created_at.desc&limit=1000`);
  const fromAds = previews.filter((e) => e.detail?.ad);
  const keywords = {}; const total = { previews: 0, checkouts: 0, sales: 0, revenue_cents: 0 };
  if (fromAds.length) {
    const people = await db.select('prospects', `source=eq.web&created_at=gte.${since}&select=id,code&order=created_at.desc&limit=1000`);
    const started = new Set((await db.select('be_events', `kind=eq.checkout_started&created_at=gte.${since}&select=ref&limit=1000`)).map((e) => e.ref));
    const orders = await db.select('orders', `livemode=is.true&refunded_at=is.null&created_at=gte.${since}&select=prospect_id,amount_cents&limit=1000`);
    const byCode = new Map(people.map((p) => [p.code, p.id]));
    for (const e of fromAds) {
      const id = byCode.get(e.ref); const sold = orders.find((o) => o.prospect_id === id);
      const k = (keywords[e.detail.ad.keyword || '(unknown)'] ||= { previews: 0, checkouts: 0, sales: 0, revenue_cents: 0 });
      for (const t of [k, total]) {
        t.previews += 1; t.checkouts += started.has(id) ? 1 : 0;
        if (sold) { t.sales += 1; t.revenue_cents += sold.amount_cents; }
      }
    }
  }
  return { checkout_open: checkoutOpen(), days, total, keywords };
}
