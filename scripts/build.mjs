// Copies only the public pages into dist. Notes, SQL and docs stay out of it.
import { build } from './landing.mjs';
import { cpSync, rmSync, mkdirSync } from 'node:fs';
const PUBLIC = ['index.html', 'privacy.html', 'terms.html', 'favicon.svg', 'robots.txt', 'sitemap.xml',
  'admin', 'client', 'onboarding', 'public', '.well-known', 'api'];
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const f of PUBLIC) cpSync(f, `dist/${f}`, { recursive: true });
await build('dist');
console.log(`dist: ${PUBLIC.length} entries`);
