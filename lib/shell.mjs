// Shared look for our own pages (preview, pay, thank-you, edit).
import { esc } from './core.mjs';
import { FONT_CSS } from './fontcss.mjs';
const CSS = `*{box-sizing:border-box;margin:0}body{background:#F3F4F6;color:#16181B;font:400 16px/1.55 Inter,system-ui,sans-serif}
main{max-width:620px;margin:0 auto;padding:26px 20px 60px}h1{font:700 40px/1.04 "Barlow Condensed",sans-serif;text-transform:uppercase;margin:14px 0}h2{font:600 26px/1.1 "Barlow Condensed",sans-serif;text-transform:uppercase;margin:30px 0 10px}
p{margin:0 0 12px}a{color:#16181B}.br{font-weight:600;font-size:14px;text-decoration:none;color:#3A3F46}.m{color:#3A3F46;font-size:14px}
.k{background:#fff;border:1px solid #B9BEC5;border-radius:8px;padding:18px;margin:14px 0}.k.f{border:2px solid #16181B}.k .t{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-weight:600;font-size:18px}.k .t b{font:700 32px "Barlow Condensed",sans-serif}
button,.b{display:block;width:100%;border:0;border-radius:6px;background:#16181B;color:#fff;font:600 17px Inter,sans-serif;padding:16px;min-height:52px;cursor:pointer;text-align:center;text-decoration:none}button.o{background:#fff;color:#16181B;border:2px solid #16181B;padding:14px}button.s{width:auto;min-height:44px;padding:10px 16px;font-size:15px}button:disabled{opacity:.55}
label{display:grid;gap:5px;font-weight:600;font-size:14px;margin:0 0 14px}input,textarea,select{font:400 16px Inter,sans-serif;padding:12px;border:1px solid #8A919A;border-radius:6px;width:100%;background:#fff;color:#16181B}
.hp{position:absolute;left:-9999px}.x{display:grid;gap:8px;padding:12px;background:#fff;border:1px solid #B9BEC5;border-radius:8px;margin-bottom:10px}[role=status]{min-height:1.5em;font-weight:600}:focus-visible{outline:3px solid #C77700;outline-offset:2px}`;
export const shell = (title, body, script = '', css = '') => `<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>${esc(title)}</title><link rel="icon" href="/favicon.svg"><style>${FONT_CSS}${CSS}${css}</style></head><body><main><a class="br" href="/">Blatant Engagement</a>${body}</main>${script ? `<script>${script}</script>` : ''}</body></html>`;
export const notice = (title, text) => shell(title, `<h1>${esc(title)}</h1><p>${text}</p>`);
