// Signed links for Brad's one manual step: telling the system a domain was bought.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { SITE_URL } from './core.mjs';
const sign = (id) => createHmac('sha256', `owner-link:${process.env.SUPABASE_SERVICE_ROLE_KEY}`).update(id).digest('hex').slice(0, 40);
export const ownerLink = (siteId) => `${SITE_URL}/owner/${siteId}/${sign(siteId)}`;
export const ownerOk = (siteId, sig) => {
  const a = Buffer.from(sign(siteId)); const b = Buffer.from(String(sig || ''));
  return a.length === b.length && timingSafeEqual(a, b);
};
