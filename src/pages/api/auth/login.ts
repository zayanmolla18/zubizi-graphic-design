import type { APIRoute } from 'astro';
import {
  CHALLENGE_COOKIE,
  SESSION_COOKIE,
  SESSION_TTL_SEC,
  createOtpChallenge,
  createSessionToken,
  hasEmailProvider,
  sanitizeNextPath,
  verifyUserCredentials,
} from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ request, cookies }) => {
  let body: { email?: string; password?: string; next?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const email = (body.email || '').trim();
  const password = body.password || '';
  if (!email || !password) {
    return new Response(JSON.stringify({ ok: false, error: 'Email and password are required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const user = await verifyUserCredentials(email, password);
  if (!user) {
    return new Response(
      JSON.stringify({ ok: false, error: 'Invalid email or password. If you are new, create an account on Sign Up.' }),
      { status: 401, headers: { 'Content-Type': 'application/json' } }
    );
  }

  const safeNext = sanitizeNextPath(body.next);

  // When SMTP or Resend is configured in .env, enforce strict 2-step email OTP verification
  if (await hasEmailProvider()) {
    const challenge = await createOtpChallenge(user, safeNext);
    if (!challenge.ok || !challenge.challengeId) {
      return new Response(
        JSON.stringify({
          ok: false,
          emailConfigured: true,
          error: challenge.error || 'Could not send verification email. Please check your SMTP/Resend settings.',
        }),
        { status: 503, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
      );
    }

    cookies.set(CHALLENGE_COOKIE, challenge.challengeId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: challenge.expiresInSec || 600,
    });

    return new Response(
      JSON.stringify({
        ok: true,
        requiresVerification: true,
        maskedEmail: challenge.maskedEmail,
        expiresInSec: challenge.expiresInSec,
        delivery: challenge.delivery,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
    );
  }

  // No SMTP/Resend configured yet: sign in directly after password verification
  // (2-step email OTP turns on automatically once SMTP_* or RESEND_API_KEY is set in .env)
  const sessionUser = { id: user.id, name: user.name, email: user.email };
  const sessionToken = await createSessionToken(sessionUser);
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
      requiresVerification: false,
      user: sessionUser,
      redirectTo: safeNext,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
