import type { APIRoute } from 'astro';
import { generateImageWithProvider } from '../../../lib/providers/imageClient';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: { prompt?: string; negativePrompt?: string; width?: number; height?: number; style?: string; count?: number };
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
    return new Response(JSON.stringify({ ok: false, error: 'Prompt is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const result = await generateImageWithProvider({
    prompt,
    negativePrompt: typeof body.negativePrompt === 'string' ? body.negativePrompt.slice(0, 1000) : '',
    width: Number(body.width) || 1024,
    height: Number(body.height) || 1024,
    style: typeof body.style === 'string' ? body.style.slice(0, 100) : '',
    count: Number(body.count) || 1,
  });

  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : result.configured ? 502 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
