import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, verifySessionToken } from './lib/auth/serverAuth';

const PUBLIC_PAGES = new Set(['/', '/login', '/signup']);

function isPublicAssetOrAuthApi(pathname: string): boolean {
  if (PUBLIC_PAGES.has(pathname)) return true;
  if (pathname.startsWith('/api/auth/')) return true;
  if (pathname.startsWith('/_astro/')) return true;
  if (pathname.startsWith('/logo/')) return true;
  if (pathname.startsWith('/images/')) return true;
  if (pathname.startsWith('/icons/')) return true;
  if (pathname.startsWith('/fonts/')) return true;
  if (pathname === '/favicon.ico' || pathname === '/robots.txt') return true;
  return false;
}

export const onRequest = defineMiddleware(async (context, next) => {
  const { pathname, search } = context.url;
  const sessionToken = context.cookies.get(SESSION_COOKIE)?.value;
  const user = verifySessionToken(sessionToken);
  context.locals.user = user;

  // Normalize trailing slash for page matching (except root '/')
  const normalized = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  if (isPublicAssetOrAuthApi(normalized)) {
    return next();
  }

  // Enforce strict authentication for every protected API and page route
  if (!user) {
    if (normalized.startsWith('/api/')) {
      return new Response(
        JSON.stringify({ ok: false, error: 'Authentication required. Please sign in to access this endpoint.' }),
        { status: 401, headers: { 'Content-Type': 'application/json' } }
      );
    }
    const nextTarget = encodeURIComponent(pathname + search);
    return context.redirect(`/login?next=${nextTarget}`, 302);
  }

  return next();
});
