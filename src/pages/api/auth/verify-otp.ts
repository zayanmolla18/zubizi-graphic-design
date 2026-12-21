import type { APIRoute } from 'astro';
import {
  CHALLENGE_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  createSessionToken,
  verifyOtpChallenge,
} from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ request, cookies }) => {
  let body: { code?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const challengeId = cookies.get(CHALLENGE_COOKIE)?.value;
  const result = await verifyOtpChallenge(challengeId, body.code || '');
  if (!result.ok || !result.user) {
    return new Response(JSON.stringify({ ok: false, error: result.error || 'Verification failed.' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  const sessionToken = await createSessionToken(result.user);
  cookies.delete(CHALLENGE_COOKIE, { path: '/' });
  cookies.set(SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: SESSION_TTL_SEC,
  });

  return new Response(
    JSON.stringify({
      ok: true,
      user: result.user,
      redirectTo: result.nextPath || '/home',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
