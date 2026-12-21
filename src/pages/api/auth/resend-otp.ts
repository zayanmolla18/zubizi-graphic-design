import type { APIRoute } from 'astro';
import { CHALLENGE_COOKIE, resendOtpChallenge } from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ cookies }) => {
  const challengeId = cookies.get(CHALLENGE_COOKIE)?.value;
  const res = await resendOtpChallenge(challengeId);
  return new Response(
    JSON.stringify({
      ok: res.ok,
      delivery: res.delivery,
      error: res.error,
      retryAfterSec: res.retryAfterSec,
    }),
    {
      status: res.ok ? 200 : res.statusCode || 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    }
  );
};
