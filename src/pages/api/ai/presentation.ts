import type { APIRoute } from 'astro';
import { generateTextWithProvider } from '../../../lib/providers/textClient';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { topic?: string; slideCount?: number; audience?: string; tone?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const topic = (body.topic || '').trim().slice(0, 1500);
  if (!topic) {
    return new Response(JSON.stringify({ ok: false, error: 'Presentation topic is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const count = Math.min(12, Math.max(3, Number(body.slideCount) || 6));
  const result = await generateTextWithProvider({
    system:
      'You are Zubizi AI Presentation Strategist. Output STRICT valid JSON only matching {"title":string,"slides":[{"title":string,"subtitle":string,"bullets":string[],"visualNote":string}]}. No markdown fences.',
    messages: [
      {
        role: 'user',
        content: `Topic: ${topic}\nSlide count: ${count}\nAudience: ${body.audience || 'General business audience'}\nTone: ${body.tone || 'Clear and persuasive'}`,
      },
    ],
    maxTokens: 1500,
  });

  if (!result.ok) {
    return new Response(JSON.stringify(result), {
      status: result.configured ? 502 : 503,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  }

  let parsed = null;
  try {
    parsed = JSON.parse((result.text || '').replace(/```json|```/g, '').trim());
  } catch {
    parsed = null;
  }

  return new Response(
    JSON.stringify({ ok: true, configured: true, provider: result.provider, model: result.model, deck: parsed, raw: result.text }),
    { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }
  );
};
