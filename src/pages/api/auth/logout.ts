import type { APIRoute } from 'astro';
import {
  CHALLENGE_COOKIE,
  SESSION_COOKIE,
  inspectSessionToken,
  revokeSessionId,
} from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ request, cookies }) => {
  let body: { expectedUserId?: string; expectedSessionId?: string; reason?: string } = {};
  try {
    const raw = await request.text();
    if (raw.trim()) body = JSON.parse(raw) as typeof body;
  } catch {
    body = {};
  }

  const token = cookies.get(SESSION_COOKIE)?.value;
  const inspected = await inspectSessionToken(token);
  const current = inspected.validSignature ? inspected.user : null;

  // If a client auto-logout specifies which account/session expired, never sign out a different account.
  if (body.expectedUserId || body.expectedSessionId) {
    if (current) {
      const userMismatch = body.expectedUserId && current.id !== body.expectedUserId;
      const sessionMismatch = body.expectedSessionId && current.sessionId && current.sessionId !== body.expectedSessionId;
      if (userMismatch || sessionMismatch) {
        return new Response(
          JSON.stringify({ ok: true, skipped: true, reason: 'different-account' }),
          { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
        );
      }
    }
  }

  if (current?.sessionId) {
    await revokeSessionId(current.sessionId, current.expiresAt);
  }

  cookies.delete(SESSION_COOKIE, { path: '/' });
  cookies.delete(CHALLENGE_COOKIE, { path: '/' });

  const redirectTo = body.reason === 'expired' ? '/login?reason=expired' : '/';
  return new Response(JSON.stringify({ ok: true, redirectTo }), {
    status: 200,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
