// Read by the monitor script inside the Google Ads account, once an hour.
import { timingSafeEqual } from 'node:crypto';
import { db, json, NOINDEX, page } from '../../lib/core.mjs';
import { adResults } from '../../lib/ads.mjs';
export default async (req, context) => {
  const want = String((await db.one('be_settings', 'key=eq.ads_token&select=value'))?.value || '');
  const got = String(context.params.token || '');
  if (want.length < 32 || got.length !== want.length || !timingSafeEqual(Buffer.from(got), Buffer.from(want))) return page(404, 'Not found', NOINDEX);
  return json(200, await adResults());
};
export const config = { path: '/api/ads-results/:token', method: 'GET' };
