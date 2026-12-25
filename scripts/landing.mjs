// The pages our ads land on. One layout, three versions, so the page says what
// the ad said. Fonts, colours and tracking come from index.html.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
const home = readFileSync('index.html', 'utf8');
const style = /<style>([\s\S]*?)<\/style>/.exec(home)[1];
const tracking = home.slice(home.indexOf('<!-- Termly'), home.indexOf('<meta charset'));

export const PAGES = {
  'start': {
    title: 'See a website for your business | Blatant Engagement', h1: 'See your website before you pay',
    sub: 'Type in your business name and what you do. Your site shows up in about a minute. If you like it, pay once and it goes live right away.',
    hint: 'Hot shot service, picker service', button: 'Show me my site',
  },
  'start/trades': {
    title: 'Websites for contractors and truckers | Blatant Engagement', h1: 'Websites for contractors and truckers',
    sub: 'Your services, equipment and safety tickets on one page, with a call button. See yours in about a minute, before you pay anything.',
    hint: 'Gravel hauling, skid steer work', button: 'Show me my site',
  },
  'start/local': {
    title: 'Web design for northern Alberta | Blatant Engagement', h1: 'Web design for northern Alberta',
    sub: 'Websites for small businesses from Grande Prairie to Fort McMurray. See yours in about a minute, before you pay anything.',
    hint: 'Plumbing, furnace repair', button: 'Show me my site',
  },
};
const CSS = `.lead{padding-top:34px}.lead .hero{align-items:start;padding-top:0}.lead h1{font-size:clamp(46px,5vw,60px)}.lead .hero p.sub{margin:16px 0 24px}.lead form{gap:14px}.lead input,.lead textarea{border-color:#fff}.lead .hint{font-weight:400;color:#b9ab9b}.lead form .b{width:100%}.lead .hero [role=status]{margin:0;font-size:16px}.lead .hero [role=status]:empty{min-height:0}
.facts{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:6px 22px;margin:14px 0 0;font-size:15px;color:#e4d9cc}.facts li{margin:0}.facts li:before{content:"";display:inline-block;width:7px;height:7px;background:#e08a55;margin-right:9px;vertical-align:2px}
@media(min-width:820px){.lead .hero{grid-template-columns:1.2fr 1fr}.lead .side{position:sticky;top:20px}}`;

export const render = (path, p) => `<!DOCTYPE html>
<html lang="en-CA">
<head>
  ${tracking}<meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${p.title}</title>
  <meta name="description" content="${p.sub}" />
  <meta property="og:title" content="${p.title}" /><meta property="og:description" content="${p.sub}" /><meta property="og:type" content="website" /><meta property="og:url" content="https://blatantengagement.com/${path}/" /><meta property="og:image" content="https://blatantengagement.com/public/logo-og.png" />
  <link rel="canonical" href="https://blatantengagement.com/start/" /><link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <style>${style}${CSS}</style>
</head>
<body>
<header><div class="w bar"><a href="/"><img class="logo" src="/public/logo-og.png" alt="Blatant Engagement"></a><a href="#price">Prices</a></div></header>
<main><section class="dark lead"><div class="w hero"><div><h1>${p.h1}</h1><p class="sub">${p.sub}</p>
<form data-start><label>Business name<input name="name" required maxlength="80" autocomplete="organization"></label>
<label><span>What you do <span class="hint">(separate with commas)</span></span><textarea name="services" rows="2" required maxlength="400" placeholder="${p.hint}"></textarea></label>
<label><span>Town <span class="hint">(optional)</span></span><input name="city" maxlength="60" placeholder="Grande Prairie"></label>
<label><span>Phone number to show on your site <span class="hint">(optional)</span></span><input name="phone" type="tel" maxlength="30" autocomplete="tel"></label>
<label class="hp" aria-hidden="true">Leave blank<input name="website" tabindex="-1" autocomplete="off"></label><button class="b">${p.button}</button><p role="status"></p></form>
<ul class="facts"><li>Free to look, from $700 if you buy</li><li>No card or email needed</li><li>No sales calls</li></ul></div>
<div class="side"><div class="phone" style="margin:0 auto"><img src="/public/sample-site.svg" alt="Sample website for a made-up hot shot company, shown on a phone"></div><p class="cap">Sample. The company is made up.</p></div></div></section>
<section id="price"><div class="w"><h2>Two prices, paid once</h2><div class="g two"><div class="k"><h3>One page</h3><div class="price">$700</div><ul><li>Services, equipment, safety tickets and area</li><li>A call button and a contact form that emails you</li><li>Your photos</li></ul></div>
<div class="k"><h3>Four pages</h3><div class="price">$1,200</div><ul><li>Everything on the one-page site</li><li>Separate pages for services, equipment and safety, and contact</li><li>Room for a full equipment list</li></ul></div></div>
<p style="margin-top:22px;max-width:65ch">Both include your own web address for the first year and hosting with no monthly bill. Prices are in Canadian dollars. Changed your mind? You have 7 days to ask for a refund, less the cost of a web address we already bought for you.</p></div></section>
<section class="cream"><div class="w"><h2>How it works</h2><ol class="st"><li><h3>See it</h3>You get a picture of your site right away.</li><li><h3>Pay by card</h3>The real site goes live as soon as the payment clears.</li><li><h3>Make it yours</h3>A private link lets you change the wording and add trucks, tickets and photos from your phone, any time.</li><li><h3>Get your own address</h3>Tell us the one you want. We register it, connect it, and can move it into your name.</li></ol></div></section>
<section><div class="w"><h2>Questions</h2>
<details><summary>What does it cost after the first year?</summary><p>There is no monthly bill for the site. The web address has a yearly renewal, paid to the registrar. For a .com that is usually under $25 a year.</p></details>
<details><summary>Can I change it later?</summary><p>Yes. You can change nearly everything yourself with your private link, as often as you like. If something will not cooperate, use the help box on that page.</p></details>
<details><summary>What happens to what I type in?</summary><p>We use it to draw your preview and keep it so you can come back to it. The preview comes down after 30 days, and a button on it takes it down sooner.</p></details>
<details><summary>Will this put me first on Google?</summary><p>We do not promise that, and be careful of anyone who does. The site is set up so Google can find it.</p></details>
<p style="margin-top:30px"><a class="b" href="#top">See your site</a></p></div></section></main>
<footer><div class="w"><span>Blatant Engagement</span><a href="mailto:hello@blatantengagement.com">hello@blatantengagement.com</a><a href="/privacy.html">Privacy</a><a href="/terms.html">Terms</a><a href="#" class="termly-display-preferences">Cookie choices</a></div></footer><script src="/public/start.js"></script></body></html>
`;
export function build(out) {
  for (const [path, p] of Object.entries(PAGES)) { mkdirSync(`${out}/${path}`, { recursive: true }); writeFileSync(`${out}/${path}/index.html`, render(path, p)); }
}
