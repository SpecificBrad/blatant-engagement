// The real, live client site: one page or four, from the same stored details.
import { esc } from './core.mjs';
import { contentFor, telHref } from './content.mjs';
import { FONT_CSS } from './fontcss.mjs';

const CSS = `*{box-sizing:border-box;margin:0}body{background:#16181B;color:#F3F4F6;font:400 16px/1.6 Inter,system-ui,sans-serif}
a{color:#FFB020}h1,h2,.nm{font-family:"Barlow Condensed",sans-serif;text-transform:uppercase;line-height:1.05}
h1{font-size:clamp(46px,8vw,84px);font-weight:700;max-width:13ch}h2{font-size:clamp(28px,4vw,40px);font-weight:600;color:#FFB020;margin-bottom:16px}
.w{max-width:1080px;margin:0 auto;padding:0 20px}header .w{display:flex;justify-content:space-between;align-items:center;gap:16px;padding-top:20px;padding-bottom:20px;flex-wrap:wrap}
.nm{font-size:26px;font-weight:700;color:#F3F4F6;text-decoration:none}nav{display:flex;gap:20px;flex-wrap:wrap}nav a{color:#C7CBD1;text-decoration:none;padding:6px 0}nav a[aria-current]{color:#FFB020}
.hero{padding:28px 0 12px;display:grid;gap:28px}.hero p{color:#C7CBD1;font-size:18px;margin:14px 0 22px}.hero img{width:100%;height:100%;max-height:440px;object-fit:cover;border-radius:6px}
@media(min-width:860px){.hero.ph{grid-template-columns:1.1fr 1fr;align-items:center}.g{grid-template-columns:repeat(2,1fr)}}
.b{display:inline-block;background:#FFB020;color:#16181B;font-weight:600;font-size:18px;padding:15px 26px;border-radius:6px;text-decoration:none;border:0;cursor:pointer}
section{padding:36px 0 8px}.g{display:grid;gap:12px}.c{background:#1E2125;border-radius:6px;padding:18px}.c b{font-size:17px;font-weight:600}.c p{color:#C7CBD1;margin-top:4px}
.r{display:flex;justify-content:space-between;gap:16px;padding:14px 0;border-bottom:1px solid #343941}.r span+span{color:#C7CBD1;text-align:right}
.t{display:flex;flex-wrap:wrap;gap:8px}.t span{border:1px solid #5B626B;border-radius:4px;padding:8px 12px;font-size:14px}.d{color:#C7CBD1;white-space:pre-line;max-width:65ch}
.ps{display:grid;gap:12px;grid-template-columns:repeat(auto-fill,minmax(230px,1fr))}.ps img{width:100%;aspect-ratio:4/3;object-fit:cover;border-radius:6px}
form{display:grid;gap:12px;max-width:520px;margin-top:20px}label{font-size:14px;color:#C7CBD1;display:grid;gap:5px}input,textarea{font:inherit;padding:12px;border-radius:6px;border:1px solid #5B626B;background:#1E2125;color:#F3F4F6;width:100%}
.hp{position:absolute;left:-9999px}footer{margin-top:48px;border-top:1px solid #343941;color:#C7CBD1;font-size:14px}footer .w{padding-top:22px;padding-bottom:30px}:focus-visible{outline:3px solid #FFB020;outline-offset:2px}`;

export const PAGE_KEYS = ['', 'services', 'equipment', 'contact'];

export function siteHtml(site, { page = '', base = '', photos = [], canonical = '', indexable = false } = {}) {
  const c = contentFor(site.data);
  const four = site.pages === 4;
  const tel = telHref(c.phone);
  const call = tel ? `<a class="b" href="${tel}">Call ${esc(c.phone)}</a>` : c.email ? `<a class="b" href="${base}${four ? '/contact' : '/#contact'}">Get in touch</a>` : '';
  const img = (id, alt) => `<img src="/api/photo/${id}" alt="${esc(alt)}" loading="lazy">`;
  const sec = (title, body, id = '') => (body ? `<section${id ? ` id="${id}"` : ''}><h2>${title}</h2>${body}</section>` : '');

  const services = c.services.length ? `<div class="g">${c.services.map((s) => `<div class="c"><b>${esc(s.name)}</b>${s.text ? `<p>${esc(s.text)}</p>` : ''}</div>`).join('')}</div>` : '';
  const equipment = c.equipment.map((e) => `<div class="r"><span>${esc(e.name)}</span><span>${esc(e.spec)}</span></div>`).join('');
  const safety = c.safety.length ? `<div class="t">${c.safety.map((s) => `<span>${esc(s)}</span>`).join('')}</div>` : '';
  const area = c.area ? `<p class="d">${esc(c.area)}</p>` : '';
  const about = c.about ? `<p class="d">${esc(c.about)}</p>` : '';
  const gallery = photos.length > 1 ? `<div class="ps">${photos.slice(1).map((p) => img(p, `${c.name} photo`)).join('')}</div>` : '';
  const form = c.email ? `<form data-site="${esc(site.slug)}"><label>Your name<input name="name" required maxlength="80" autocomplete="name"></label>
<label>Your phone or email<input name="reach" required maxlength="120"></label><label>What do you need?<textarea name="message" rows="4" required maxlength="2000"></textarea></label>
<label class="hp" aria-hidden="true">Leave blank<input name="website" tabindex="-1" autocomplete="off"></label><button class="b">Send</button><p role="status"></p></form>` : '';
  const contact = `${c.phone ? `<p style="font-size:22px;font-weight:600">${tel ? `<a href="${tel}">${esc(c.phone)}</a>` : esc(c.phone)}</p>` : ''}
${c.address ? `<p class="d">${esc(c.address)}</p>` : ''}${c.hours ? `<p class="d">${esc(c.hours)}</p>` : ''}${form}`;
  const hero = `<div class="hero${photos.length ? ' ph' : ''}"><div><h1>${esc(c.headline)}</h1><p>${esc(c.sub)}</p>${call}</div>${photos.length ? img(photos[0], c.name) : ''}</div>`;

  let body; let title = `${c.name}${c.city ? ` | ${c.city}, Alberta` : ''}`;
  if (!four) {
    body = hero + sec('What we do', services) + sec('About', about) + sec('Equipment', equipment) + sec('Safety', safety) + sec('Where we work', area) + sec('Photos', gallery) + sec('Contact', contact, 'contact');
  } else if (page === 'services') {
    title = `Services | ${c.name}`; body = sec('Services', services) + sec('Where we work', area) + `<section>${call}</section>`;
  } else if (page === 'equipment') {
    title = `Equipment and safety | ${c.name}`;
    body = sec('Equipment', equipment || '<p class="d">Call for current units and availability.</p>') + sec('Safety', safety || '<p class="d">Safety documents available on request.</p>') + sec('Photos', gallery) + `<section>${call}</section>`;
  } else if (page === 'contact') {
    title = `Contact | ${c.name}`; body = sec('Contact', contact, 'contact');
  } else body = hero + sec('What we do', services) + sec('About', about) + sec('Where we work', area);

  const nav = four ? `<nav>${[['', 'Home'], ['services', 'Services'], ['equipment', 'Equipment and safety'], ['contact', 'Contact']]
    .map(([k, t]) => `<a href="${base}/${k}"${k === page ? ' aria-current="page"' : ''}>${t}</a>`).join('')}</nav>` : '';
  const desc = `${c.headline}. ${c.sub}`.slice(0, 155);
  return `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">${indexable ? '' : '<meta name="robots" content="noindex">'}${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<style>${FONT_CSS}${CSS}</style></head><body><header><div class="w"><a class="nm" href="${base || ''}/">${esc(c.name)}</a>${nav}</div></header>
<main class="w">${body}</main><footer><div class="w">${esc(c.name)}${c.city ? `, ${esc(c.city)}, Alberta` : ''}. Site by <a href="https://blatantengagement.com">Blatant Engagement</a>.</div></footer>
<script>document.querySelector('form[data-site]')?.addEventListener('submit',async e=>{e.preventDefault();const f=e.target,s=f.querySelector('[role=status]'),b=f.querySelector('button');b.disabled=true;s.textContent='Sending...';
try{const r=await fetch('/api/site-contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({site:f.dataset.site,...Object.fromEntries(new FormData(f))})});if(!r.ok)throw 0;s.textContent='Sent. Thanks.';f.reset()}
catch{s.textContent='That did not send. Please call instead.'}b.disabled=false})</script></body></html>`;
}
