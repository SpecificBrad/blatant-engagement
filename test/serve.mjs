// Local look at the pages with the fake world: node test/serve.mjs, port 8098.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { world } from './world.mjs';
const w = await world(); const F = '../netlify/functions/'; const imp = async (n) => (await import(`${F}${n}.mjs`)).default;
const [prev, act, thanks, site, photo, edit, editApi, startApi] = await Promise.all(['preview', 'preview-actions', 'thanks', 'site', 'photo', 'edit-page', 'edit-api', 'start-site'].map(imp));
const { letterHtml } = await import('../lib/letter.mjs');
await w.rows(`insert into prospects (code,business_name,city,phone,site_data,expires_at) values ('testcode','Northline Hot Shot Ltd','Hythe','780-555-0100','{"name":"Northline Hot Shot Ltd","city":"Hythe","phone":"780-555-0100","services":["Hot shot service","Picker service"]}', now()+interval '60 days')`);
const R = [[/^\/p\/(.+)$/, prev, 'code'], [/^\/api\/(?:scan|optout|checkout)$/, act], [/^\/api\/start$/, startApi], [/^\/api\/edit$/, editApi], [/^\/api\/photo\/(.+)$/, photo, 'id'], [/^\/thanks$/, thanks], [/^\/edit\/(.+)$/, edit, 'token'], [/^\/s\/([^/]+)$/, site, 'slug']];
createServer(async (q, r) => {
  let b = []; for await (const c of q) b.push(c); b = Buffer.concat(b); const u = new URL(q.url, 'http://localhost:8098');
  if (u.pathname === '/letter') { r.setHeader('Content-Type', 'text/html'); return r.end(await letterHtml({ code: 'testcode', business_name: 'Northline Hot Shot Ltd' }, u.searchParams.has('2'))); }
  if (u.pathname === '/_pay') { const id = Object.keys(w.sessions).at(-1); w.pay(id); r.writeHead(302, { Location: `/thanks?s=${id}` }); return r.end(); }
  for (const [re, fn, k] of R) { const m = re.exec(u.pathname); if (!m) continue; const res = await fn(new Request(u, { method: q.method, headers: q.headers, body: b.length ? b : undefined }), { params: k ? { [k]: m[1] } : {} }); r.writeHead(res.status, Object.fromEntries(res.headers)); return r.end(Buffer.from(await res.arrayBuffer())); }
  let f = `dist${u.pathname}`; if (f.endsWith('/')) f += 'index.html'; if (!existsSync(f)) { r.writeHead(404); return r.end(); }
  r.setHeader('Content-Type', { html: 'text/html', js: 'text/javascript', svg: 'image/svg+xml', woff2: 'font/woff2', png: 'image/png' }[f.split('.').pop()] || 'text/plain'); r.end(readFileSync(f));
}).listen(8098);
