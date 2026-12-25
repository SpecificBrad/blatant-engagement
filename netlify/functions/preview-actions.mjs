// Scan counting, opt-out and checkout for a preview.
import { db, json, readJson, sameOrigin, isCode, PACKAGES, SITE_URL, checkoutOpen, stripe, logEvent, tellBrad } from '../../lib/core.mjs';

export default async (req) => {
  if (!sameOrigin(req)) return json(403, { error: 'forbidden' });
  const body = await readJson(req, 2000);
  if (!body || !isCode(body.code)) return json(400, { error: 'bad request' });
  const p = await db.one('prospects', `code=eq.${body.code}&select=id,code,status,business_name,contact_email,scan_count,first_scan_at,expires_at`);
  if (!p || p.status === 'optout') return json(404, { error: 'not found' });
  const now = new Date().toISOString();
  const action = new URL(req.url).pathname.split('/').pop();

  if (action === 'scan') {
    await db.update('prospects', `id=eq.${p.id}`, { scan_count: p.scan_count + 1, last_scan_at: now, first_scan_at: p.first_scan_at || now });
    if (!p.first_scan_at) await logEvent('first_scan', p.id);
    return json(200, { ok: true });
  }
  if (action === 'optout') {
    if (p.status === 'paid') return json(409, { error: 'already paid' });
    await db.update('prospects', `id=eq.${p.id}`, { status: 'optout' });
    await logEvent('optout', p.id);
    return json(200, { ok: true });
  }
  // checkout
  const pkg = Object.hasOwn(PACKAGES, body.package) ? PACKAGES[body.package] : null;
  if (!pkg) return json(400, { error: 'bad package' });
  if (p.status === 'paid') return json(409, { error: 'already paid' });
  if (p.expires_at && new Date(p.expires_at) < new Date()) return json(410, { error: 'expired' });
  if (!checkoutOpen()) return json(503, { error: 'payment not open' });
  try {
    const s = await stripe('POST', 'checkout/sessions', {
      mode: 'payment',
      // Cards only (Apple Pay and Google Pay included). Bank debits settle days
      // later, and the site must go live the moment it is paid for.
      'payment_method_types[0]': 'card',
      // Stripe's Managed Payments is on by default for this account. It is for
      // digital products only (not web design), adds 3.5% and changes the total.
      'managed_payments[enabled]': 'false',
      'adaptive_pricing[enabled]': 'false',
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'cad',
      'line_items[0][price_data][unit_amount]': String(pkg.cents),
      'line_items[0][price_data][product_data][name]': `${pkg.label} for ${p.business_name}`.slice(0, 200),
      'line_items[0][price_data][product_data][description]': 'One-time price. Web address for the first year included.',
      'phone_number_collection[enabled]': 'true',
      'custom_fields[0][key]': 'domain',
      'custom_fields[0][label][type]': 'custom',
      'custom_fields[0][label][custom]': 'Web address you want',
      'custom_fields[0][type]': 'text',
      'custom_fields[0][optional]': 'true',
      'custom_fields[0][text][maximum_length]': '80',
      'custom_text[submit][message]': `By paying you agree to the terms at ${SITE_URL}/terms.html#websites, including the 7-day refund.`,
      ...(p.contact_email ? { customer_email: p.contact_email } : {}),
      success_url: `${SITE_URL}/thanks?s={CHECKOUT_SESSION_ID}`,
      cancel_url: `${SITE_URL}/p/${p.code}#pay`,
      'metadata[flow]': 'site', 'metadata[prospect_id]': p.id, 'metadata[package]': body.package,
      'payment_intent_data[metadata][flow]': 'site', 'payment_intent_data[metadata][prospect_id]': p.id,
    });
    const before = await db.one('be_events', `kind=eq.checkout_started&ref=eq.${p.id}&select=id`);
    await logEvent('checkout_started', p.id, { package: body.package });
    if (!before) await tellBrad(`${p.business_name} opened the payment page (${pkg.price}). You get a sale notice if they pay.`, true);
    return json(200, { url: s.url });
  } catch (e) { console.error(e.message); return json(502, { error: 'payment unavailable' }); }
};
export const config = { path: ['/api/scan', '/api/optout', '/api/checkout'], method: 'POST' };
