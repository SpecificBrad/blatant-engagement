// Landing page after payment. Asks Stripe directly whether it was paid, so the
// site goes live even if no webhook is set up.
import { page, NOINDEX, stripe, SITE_URL, esc } from '../../lib/core.mjs';
import { fulfil } from '../../lib/fulfil.mjs';
import { shell, notice } from '../../lib/shell.mjs';

export default async (req) => {
  const id = new URL(req.url).searchParams.get('s') || '';
  if (!/^cs_(live|test)_[A-Za-z0-9]{10,200}$/.test(id)) return page(400, notice('Nothing to show here', 'Your confirmation email has your links.'), NOINDEX);
  try {
    const done = await fulfil(await stripe('GET', `checkout/sessions/${id}`));
    if (!done) return page(200, notice('Payment not finished', 'We have not received a completed payment for this order. If you did pay, your confirmation email will arrive within the hour.'), NOINDEX);
    const { site, order } = done;
    return page(200, shell('Your site is live', `<h1>Your site is live</h1><p>Paid, published and working now. We also emailed these links to ${esc(order.email.replace(/^(.).*@/, '$1***@'))}.</p>
<p><a class="b" href="/edit/${site.edit_token}">Add your details and photos</a></p><p><a href="${SITE_URL}/s/${site.slug}">See your site</a></p>
<h2>Your own web address</h2><p>${order.domain_wanted ? `You asked for ${esc(order.domain_wanted)}. If it is available, we register it, connect it and email you when it works.` : 'Pick the one you want on the details page. We register it and connect it.'}</p>`),
    { ...NOINDEX, 'Referrer-Policy': 'no-referrer' });
  } catch (e) {
    console.error('thanks', e.message);
    return page(200, notice('Thanks, we have your order', 'Your site is still being set up. Your links will arrive by email within the hour. If they do not, email <a href="mailto:hello@blatantengagement.com">hello@blatantengagement.com</a>.'), NOINDEX);
  }
};
export const config = { path: '/thanks', method: 'GET' };
