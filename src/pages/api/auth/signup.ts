import type { APIRoute } from 'astro';
import { registerUser } from '../../../lib/auth/serverAuth';

export const POST: APIRoute = async ({ request }) => {
  let body: { name?: string; email?: string; password?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const res = await registerUser(body.name || '', body.email || '', body.password || '');
  return new Response(JSON.stringify(res), {
    status: res.ok ? 201 : 400,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
