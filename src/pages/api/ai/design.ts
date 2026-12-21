import type { APIRoute } from 'astro';
import { generateTextWithProvider } from '../../../lib/providers/textClient';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { prompt?: string; format?: string; tone?: string; width?: number; height?: number };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const prompt = (body.prompt || '').trim().slice(0, 2000);
  if (!prompt) {
    return new Response(JSON.stringify({ ok: false, error: 'Design brief is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const result = await generateTextWithProvider({
    system:
      'You are Zubizi AI Design Architect. Respond with STRICT valid JSON only (no markdown fences) matching {"headline":string,"eyebrow":string,"subheadline":string,"cta":string,"palette":{"bg":string,"primary":string,"accent":string,"text":string},"rationale":string}. Colors must be 6-digit hex codes with high contrast.',
    messages: [
      {
        role: 'user',
        content: `Design brief: ${prompt}\nFormat: ${body.format || 'Instagram Post'} (${body.width || 1080}x${body.height || 1080})\nTone: ${body.tone || 'Modern & Premium'}`,
      },
    ],
    maxTokens: 700,
  });

  if (!result.ok) {
    return new Response(JSON.stringify(result), {
      status: result.configured ? 502 : 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  let parsed = null;
  try {
    const cleaned = (result.text || '').replace(/```json|```/g, '').trim();
    parsed = JSON.parse(cleaned);
  } catch {
    parsed = null;
  }

  return new Response(
    JSON.stringify({
      ok: true,
      configured: true,
      provider: result.provider,
      model: result.model,
      brief: parsed,
      raw: result.text,
    }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
