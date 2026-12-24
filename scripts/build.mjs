// Copies only the public pages into dist. Notes, SQL and docs stay out of it.
import { cpSync, rmSync, mkdirSync } from 'node:fs';
const PUBLIC = ['index.html', 'privacy.html', 'terms.html', 'favicon.svg', 'robots.txt', 'sitemap.xml',
  'admin', 'client', 'onboarding', 'start', 'public', '.well-known', 'api'];
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
for (const f of PUBLIC) cpSync(f, `dist/${f}`, { recursive: true });
console.log(`dist: ${PUBLIC.length} entries`);
