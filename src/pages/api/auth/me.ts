import type { APIRoute } from 'astro';
import { SESSION_COOKIE, isExpiredSessionToken } from '../../../lib/auth/serverAuth';

export const GET: APIRoute = async ({ locals, cookies }) => {
  if (!locals.user) {
    const expired = await isExpiredSessionToken(cookies.get(SESSION_COOKIE)?.value);
    return new Response(JSON.stringify({ ok: false, expired, user: null, serverNow: Date.now() }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }
  return new Response(JSON.stringify({ ok: true, user: locals.user, serverNow: Date.now() }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
