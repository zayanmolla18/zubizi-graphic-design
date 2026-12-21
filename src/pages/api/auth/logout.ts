import type { APIRoute } from 'astro';
import { CHALLENGE_COOKIE, SESSION_COOKIE } from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ cookies }) => {
  cookies.delete(SESSION_COOKIE, { path: '/' });
  cookies.delete(CHALLENGE_COOKIE, { path: '/' });
  return new Response(JSON.stringify({ ok: true, redirectTo: '/' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
};
