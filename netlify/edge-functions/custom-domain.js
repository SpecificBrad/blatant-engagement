// A client's own domain points at this same Netlify site. Requests that arrive
// on it are answered with their site instead of ours.
const OURS = /(^|\.)blatantengagement\.com$|\.netlify\.app$|^localhost$/;
export default async (request) => {
  const url = new URL(request.url);
  if (OURS.test(url.hostname)) {
    // The internal route is only for rewrites from here.
    return url.pathname.startsWith('/_h/') ? new Response('Not found', { status: 404 }) : undefined;
  }
  if (/^\/(api|public|\.well-known|\.netlify)\//.test(url.pathname)) return undefined;
  if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\n', { headers: { 'Content-Type': 'text/plain' } });
  if (url.pathname === '/favicon.ico') return new Response(null, { status: 204 });
  const page = url.pathname.replace(/^\/+|\/+$/g, '');
  if (!/^[a-z]*$/.test(page)) return new Response('Not found', { status: 404 });
  return new URL(`/_h/${url.hostname}${page ? `/${page}` : ''}`, request.url);
};
export const config = { path: '/*' };
