import { db, page, NOINDEX, isCode, esc, checkoutOpen, SITE_URL } from '../../lib/core.mjs';
import { previewSvg } from '../../lib/preview.mjs';
import { shell, notice } from '../../lib/shell.mjs';
import { settings } from '../../lib/core.mjs';
import { leadEmailsOn, mailAddress, OPTIN_TEXT } from '../../lib/leads.mjs';

const CSS = `body{background:#16181B}main{padding:0;max-width:430px;background:#16181B}main>.br{display:block;background:#FFB020;color:#16181B;padding:10px 20px}
.shot{display:block;width:100%;height:auto;user-select:none;-webkit-user-select:none;pointer-events:none}.pay{background:#F3F4F6;padding:26px 20px 130px}
.bar{position:fixed;left:0;right:0;bottom:0;background:#F3F4F6;padding:12px 20px calc(14px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px rgba(0,0,0,.45)}.bar div{max-width:390px;margin:0 auto}.bar p{font-weight:600;font-size:15px;margin-bottom:8px}
.off{background:none;color:#3A3F46;text-decoration:underline;font-weight:400;font-size:14px;min-height:44px;padding:8px}`;

export default async (req, context) => {
  const file = context.params.code || '';
  const svg = file.endsWith('.svg');
  const code = svg ? file.slice(0, -4) : file;
  const gone = () => page(404, notice('This preview is not here', 'It may have expired or been taken down. You can <a href="/start/">see a site for your business</a> in about a minute.'), NOINDEX);
  if (!isCode(code)) return gone();
  const p = await db.one('prospects', `code=eq.${code}&select=*`);
  if (!p || p.status === 'optout' || (p.expires_at && new Date(p.expires_at) < new Date() && p.status !== 'paid')) return gone();

  if (svg) {
    return new Response(await previewSvg({ name: p.business_name, city: p.city, phone: p.phone, ...p.site_data }), {
      headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'private, max-age=300', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'", ...NOINDEX },
    });
  }
  if (p.status === 'paid') return page(200, notice('This site is live', 'It has been paid for and published. If it is yours, the links are in your confirmation email.'), NOINDEX);

  const name = esc(p.business_name);
  const until = p.expires_at ? new Date(p.expires_at).toLocaleDateString('en-CA', { month: 'long', day: 'numeric', timeZone: 'America/Edmonton' }) : '';
  const open = checkoutOpen(); const self = p.source === 'web';
  const cfg = self ? await settings() : {};
  const keep = !self ? '' : `<div class="k" id="keep"><div class="t">Not ready? Keep this link</div><p style="margin-top:8px">You need it to get back here.</p><button class="o" id="copy">Copy the link</button>${leadEmailsOn(cfg) && !p.link_sent_at ? `<form id="mail" style="margin-top:18px"><label>Or email it to me<input name="email" type="email" required maxlength="200" autocomplete="email"></label><label style="display:flex;gap:10px;align-items:flex-start;font-weight:400"><input type="checkbox" name="remind" style="width:22px;height:22px;flex:none;margin:0">${OPTIN_TEXT}</label><button class="o">Email me the link</button><p class="m" style="margin-top:10px">From Blatant Engagement, ${esc(mailAddress(cfg))}, hello@blatantengagement.com.</p></form>` : ''}<p id="kept" aria-live="polite" style="margin-top:10px;font-weight:600"></p></div>`;
  const btn = (pkg, text, cls = '') => `<button class="${cls}" data-pkg="${pkg}"${open ? '' : ' disabled'}>${text}</button>`;
  const body = `<img class="shot" src="/p/${code}.svg" alt="Picture of a website for ${name}" draggable="false">
<div class="pay" id="pay"><h1>Make it yours, ${name}</h1><p>This is a picture of a finished website. Pay once and the real one goes live right away, then you add your photos and details.</p>
<div class="k f"><div class="t">One page <b>$700</b></div><p>Everything you just saw, on one page.</p>${btn('one', 'Pay $700')}</div>
<div class="k"><div class="t">Four pages <b>$1,200</b></div><p>Home, services, equipment and safety, and contact.</p>${btn('four', 'Pay $1,200', 'o')}</div>
<p role="status">${open ? '' : 'Online payment is not open yet. Email <a href="mailto:hello@blatantengagement.com">hello@blatantengagement.com</a> and we will hold this for you.'}</p>
${keep}<h2>What happens next</h2><ol style="padding-left:20px"><li>Your site goes live at a Blatant Engagement address right after you pay.</li><li>You get a private link to change the details and add photos, any time.</li><li>We register your own web address and connect it. The first year is included, and it goes into your name.</li></ol>
<p class="m" style="margin-top:14px">Prices are in Canadian dollars. By paying you agree to the <a href="/terms.html#websites">terms</a>, including the 7-day refund. Card details go to Stripe and we never see them. ${until ? `This preview comes down ${until}.` : ''}</p>
<p class="m">${self ? 'Made by someone who typed in this business name. Not yours, or not interested?' : `We made this from public listings, so tell us if something is wrong. ${name} has not endorsed it. Not interested?`}</p><button class="off" id="off">Take this preview down</button></div>
<div class="bar"><div><p>This site is ready for ${name}.</p><a class="b" href="#pay">Make it yours, from $700</a></div></div>`;
  const script = `const code=${JSON.stringify(code)},st=document.querySelector('[role=status]');
if(!new URLSearchParams(location.search).has('me')&&!sessionStorage.getItem('s'+code)){try{sessionStorage.setItem('s'+code,1)}catch{}fetch('/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})}).catch(()=>{})}
document.querySelectorAll('[data-pkg]').forEach(b=>b.onclick=async()=>{b.disabled=true;st.textContent='Opening the payment page...';try{const r=await fetch('/api/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,package:b.dataset.pkg})});const j=await r.json();if(!r.ok)throw 0;location.href=j.url}catch{st.textContent='The payment page did not open. Try again, or email hello@blatantengagement.com.';b.disabled=false}});
const kept=document.getElementById('kept'),link=location.origin+location.pathname;
if(kept){document.getElementById('copy').onclick=async()=>{try{await navigator.clipboard.writeText(link);kept.textContent='Copied.'}catch{kept.textContent=link}};
const f=document.getElementById('mail');if(f)f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;kept.textContent='Sending...';try{const r=await fetch('/api/email-link',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,email:f.email.value,remind:f.remind.checked})});const j=await r.json();if(!r.ok)throw Error(j.error);f.remove();kept.textContent='Sent. Check your inbox.'}catch(x){kept.textContent=x.message;b.disabled=false}}}
addEventListener('pageshow',e=>{if(e.persisted){location.reload()}});
document.getElementById('off').onclick=async()=>{if(!confirm('Take this preview down for good? We will not mail you again.'))return;const r=await fetch('/api/optout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code})});if(r.ok)document.querySelector('main').innerHTML='<div class="pay"><h1>Done</h1><p>The preview is gone and you are off our list.</p></div>'};
new IntersectionObserver(([e])=>document.querySelector('.bar').hidden=e.isIntersecting).observe(document.getElementById('pay'));`;
  return page(200, shell(`A website for ${p.business_name}`, body, script, CSS + '.bar[hidden]{display:none}'), NOINDEX);
};
export const config = { path: '/p/:code', method: 'GET' };
