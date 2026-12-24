import { db, isUuid } from '../../lib/core.mjs';
export default async (req, context) => {
  const id = context.params.id;
  const row = isUuid(id) ? await db.one('site_photos', `id=eq.${id}&select=mime,data_b64`) : null;
  if (!row) return new Response('Not found', { status: 404 });
  return new Response(Buffer.from(row.data_b64, 'base64'), {
    headers: { 'Content-Type': row.mime === 'image/webp' ? 'image/webp' : 'image/jpeg', 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' },
  });
};
export const config = { path: '/api/photo/:id', method: 'GET' };
