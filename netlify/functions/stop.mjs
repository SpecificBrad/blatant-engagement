// Unsubscribe. The link opens a page with one button, so a mail scanner that
// follows links cannot unsubscribe someone; mail apps can post to it directly.
import { db, page, NOINDEX, isUuid } from '../../lib/core.mjs';
import { signedOk } from '../../lib/leads.mjs';
import { shell, notice } from '../../lib/shell.mjs';
const H = { ...NOINDEX, 'Referrer-Policy': 'no-referrer' };
export default async (req, context) => {
  const { kind, id, sig } = context.params;
  if (!['p', 'o'].includes(kind) || !isUuid(id) || !signedOk(`stop:${kind}:${id}`, sig)) return page(404, notice('Not found', 'That link is not valid. Email <a href="mailto:hello@blatantengagement.com">hello@blatantengagement.com</a> and we will take you off the list.'), H);
  if (req.method !== 'POST') return page(200, shell('Stop emails', '<h1>Stop our emails?</h1><p>We will not send you any more reminders or check-ins. Receipts and replies to your own questions still come through.</p><form method="post"><button>Stop the emails</button></form>'), H);
  const row = await db.one(kind === 'p' ? 'prospects' : 'orders', `id=eq.${id}&select=${kind === 'p' ? 'contact_email' : 'email'}`);
  const email = (row?.contact_email || row?.email || '').toLowerCase();
  if (email) await db.insertIfNew('be_unsubscribes', { email }, 'email');
  return page(200, notice('Done', 'You will not get any more of these emails.'), H);
};
export const config = { path: '/stop/:kind/:id/:sig', method: ['GET', 'POST'] };
