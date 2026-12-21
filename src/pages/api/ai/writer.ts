import type { APIRoute } from 'astro';
import { generateTextWithProvider } from '../../../lib/providers/textClient';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { prompt?: string; format?: string; tone?: string; length?: string };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const prompt = (body.prompt || '').trim().slice(0, 3000);
  if (!prompt) {
    return new Response(JSON.stringify({ ok: false, error: 'Writing prompt is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const result = await generateTextWithProvider({
    system: `You are Zubizi AI Copywriter. Produce polished, original ${body.format || 'marketing copy'} in a ${body.tone || 'Confident'} tone. Target length: ${body.length || 'Medium'}. Return ready-to-use copy directly.`,
    messages: [{ role: 'user', content: prompt }],
    maxTokens: 1200,
  });

  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : result.configured ? 502 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
