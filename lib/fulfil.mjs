// Turns a paid Stripe session into a live site. Safe to call any number of
// times, from the thank-you page, the webhook and the hourly sweep: every step
// checks whether it has already been done, so a crash midway is picked up later.
import { db, q, PACKAGES, SITE_URL, slugify, newToken, newCode, claim, unclaim, sendEmail, tellBrad, logEvent, stripeLive } from './core.mjs';
import { contentFor } from './content.mjs';
import { ownerLink } from './owner.mjs';
import { settings } from './core.mjs';
import { footer } from './leads.mjs';

export function isOurSale(session) {
  const pkg = PACKAGES[session?.metadata?.package];
  return session?.metadata?.flow === 'site' && !!pkg
    && session.payment_status === 'paid' && session.status === 'complete'
    && session.currency === 'cad' && session.amount_total === pkg.cents
    // Never build a real site for test money once the live key is in.
    && (session.livemode === true || !stripeLive());
}

async function makeSite(order, prospect) {
  const existing = await db.one('sites', `order_id=eq.${order.id}&select=*`);
  if (existing) return existing;
  const data = { ...contentFor(prospect.site_data), email: order.email };
  data.phone ||= order.phone || '';
  const base = slugify(data.name);
  for (let i = 0; i < 6; i += 1) {
    const slug = i === 0 ? base : `${base}-${newCode(4)}`;
    if (await db.one('sites', `slug=eq.${q(slug)}&select=id`)) continue;
    const made = await db.insertIfNew('sites', {
      order_id: order.id, slug, edit_token: newToken(), pages: PACKAGES[order.package].pages, data,
    }, 'order_id');
    return made[0] || db.one('sites', `order_id=eq.${order.id}&select=*`);
  }
  throw new Error('could not find a free site address');
}

export async function fulfil(session) {
  if (!isOurSale(session)) return null;
  const { prospect_id, package: pkg } = session.metadata;
  const prospect = await db.one('prospects', `id=eq.${q(prospect_id)}&select=*`);
  if (!prospect) throw new Error(`paid session ${session.id} has no prospect`);
  const email = (session.customer_details?.email || session.customer_email || '').toLowerCase();
  const wanted = (session.custom_fields || []).find((f) => f.key === 'domain')?.text?.value || null;

  let [order] = await db.insertIfNew('orders', {
    stripe_session_id: session.id, prospect_id, package: pkg, amount_cents: session.amount_total,
    currency: session.currency, livemode: !!session.livemode, email,
    phone: session.customer_details?.phone || null, domain_wanted: wanted,
  }, 'stripe_session_id');
  order ||= await db.one('orders', `stripe_session_id=eq.${q(session.id)}&select=*`);

  const site = await makeSite(order, prospect);
  if (prospect.status !== 'paid') await db.update('prospects', `id=eq.${prospect.id}`, { status: 'paid' });

  // Same record the existing pipeline board shows, so sales appear there too.
  if (!order.client_id) {
    const portal_token = crypto.randomUUID();
    const [client] = await db.insert('clients', {
      name: session.customer_details?.name || prospect.owner_name || prospect.business_name, email,
      phone: order.phone, business_name: prospect.business_name, package: pkg, price: order.amount_cents / 100,
      portal_token, status: 'complete', live_url: `${SITE_URL}/s/${site.slug}`, deposit_paid_at: order.created_at,
      stage_updated_at: new Date().toISOString(), stripe_customer_id: session.customer || null,
      notes: `Paid in full online. Edit page: /edit/ (order ${order.id})`,
    });
    const linked = await db.update('orders', `id=eq.${order.id}&client_id=is.null`, { client_id: client.id });
    if (linked.length) {
      await db.insert('transactions', { client_id: client.id, amount: order.amount_cents / 100, type: 'payment', description: `Website paid in full, Stripe ${session.id}` });
    } else await db.remove('clients', `id=eq.${client.id}`); // another run got there first
  }

  if (await claim('orders', order.id, 'confirm_sent_at')) {
    try {
      await sendEmail({ to: order.email, subject: `${prospect.business_name}: your website is live`, text: welcomeText(prospect, order, site) + footer(await settings(), 'o', order.id) });
    } catch (e) { await unclaim('orders', order.id, 'confirm_sent_at'); throw e; }
  }
  if (await claim('orders', order.id, 'brad_told_at')) {
    const text = `${session.livemode ? 'SOLD' : 'TEST SALE'}: ${prospect.business_name}, ${PACKAGES[pkg].price}\nLive at ${SITE_URL}/s/${site.slug}\nWeb address they want: ${wanted || 'not given yet'}\n\nYour job: buy the domain at Porkbun, then tap this:\n${ownerLink(site.id)}`;
    const told = await tellBrad(text);
    await sendEmail({ to: 'goblackcar@gmail.com', subject: `[BE sale] ${prospect.business_name}, ${PACKAGES[pkg].price}`, text }).catch(async (e) => {
      console.error('sale notice failed', e.message);
      if (!told) await unclaim('orders', order.id, 'brad_told_at');
    });
    await logEvent('sale', order.id, { package: pkg, live: !!session.livemode });
  }
  return { order, site, prospect };
}

const welcomeText = (p, o, s) => `Hi,

Your website for ${p.business_name} is live:
${SITE_URL}/s/${s.slug}

Next, add your own details. This private page lets you change your phone number, services, equipment, safety tickets and photos. Changes show up right away, as often as you like:
${SITE_URL}/edit/${s.edit_token}

Keep that link to yourself, since anyone who has it can edit your site.

${o.domain_wanted ? `You asked for the web address ${o.domain_wanted}. If it is available, we will register it, connect it, and email you when it works.` : 'You have not picked a web address yet. Enter the one you want on the same page and we will register it and connect it.'}

You paid ${PACKAGES[o.package].price} CAD, one time. Stripe sends the card receipt separately if you have receipts turned on.

Questions? Reply to this email.`;
