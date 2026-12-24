// The mailed piece. Side one is Blatant Engagement (top left stays clear for
// the envelope window); side two is the short pitch and the owner's own code.
import QRCode from 'qrcode';
import { esc, SITE_URL } from './core.mjs';
import { FONTS } from './fonts.mjs';

// Fonts travel inside the file: the printer must not depend on our site.
const face = (f, w, d) => `@font-face{font-family:"${f}";font-weight:${w};src:url(data:font/woff;base64,${d}) format("woff")}`;
const FACES = face('Barlow Condensed', 700, FONTS.barlow700) + face('Inter', 400, FONTS.inter400) + face('Inter', 700, FONTS.inter600);

export async function letterHtml(p, second = false) {
  const url = `${SITE_URL}/p/${p.code}`;
  const qr = await QRCode.toString(url, { type: 'svg', margin: 0, errorCorrectionLevel: 'M' });
  const name = esc(p.business_name);
  return `<!doctype html><html><head><meta charset="utf-8"><style>${FACES}@page{size:8.5in 11in;margin:0}*{box-sizing:border-box;margin:0}body{font:400 15pt/1.5 Inter,Arial,sans-serif;color:#16181B}
.p{width:8.5in;height:11in;padding:.75in;position:relative;page-break-after:always;overflow:hidden}.p:last-child{page-break-after:auto}h1{font:700 54pt/1 "Barlow Condensed","Arial Narrow",Arial,sans-serif;text-transform:uppercase}h2{font:700 38pt/1.05 "Barlow Condensed","Arial Narrow",Arial,sans-serif;text-transform:uppercase}
.front{position:absolute;left:.75in;right:.75in;top:4.9in}.bar{width:1.4in;height:.12in;background:#FFB020;margin:0 0 .3in}.qr{width:2.7in;height:2.7in}.qr svg{width:100%;height:100%;display:block}.row{display:flex;gap:.45in;align-items:center;margin:.4in 0}.s{font-size:11pt;color:#3A3F46;position:absolute;left:.75in;right:.75in;bottom:.7in}p+p{margin-top:.16in}</style></head><body>
<div class="p"><div class="front"><div class="bar"></div><h1>Blatant Engagement</h1><p style="margin-top:.25in;font-size:19pt">Websites for the people who do the work up here.</p></div></div>
<div class="p"><div class="bar"></div><h2>${second ? `${name}, your website is still here` : `We built ${name} a website`}</h2>
<p style="margin-top:.25in">${second ? 'Someone had a look, so here is the code again.' : 'Nobody asked us to, so there is no bill. Have a look. If you like it, it is yours the same day.'}</p>
<div class="row"><div class="qr">${qr}</div><div><p><b>Scan it with your phone camera.</b></p><p>Or type:<br>blatantengagement.com/p/${p.code}</p></div></div>
<p><b>$700</b> for one page. <b>$1,200</b> for four. One time, Canadian, web address included for the first year.</p><p>When a company checks you out before calling, this is what they find.</p>
<div class="s">Made from your public business listing. Not interested? Open the page and press "Take this preview down", or email hello@blatantengagement.com. Either way, we will not write again.</div></div></body></html>`;
}
