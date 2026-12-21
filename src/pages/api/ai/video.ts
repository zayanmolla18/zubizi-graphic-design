import type { APIRoute } from 'astro';
import { generateVideoWithProvider } from '../../../lib/providers/videoClient';

export const prerender = false;

export const POST: APIRoute = async ({ request }) => {
  let body: {
    mode?: 'text-to-video' | 'image-to-video';
    prompt?: string;
    aspectRatio?: string;
    durationSec?: number;
    cameraMovement?: string;
    style?: string;
    referenceImageUrl?: string;
  };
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
    return new Response(JSON.stringify({ ok: false, error: 'Video prompt is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const result = await generateVideoWithProvider({
    mode: body.mode === 'image-to-video' ? 'image-to-video' : 'text-to-video',
    prompt,
    aspectRatio: typeof body.aspectRatio === 'string' ? body.aspectRatio : '16:9',
    durationSec: Number(body.durationSec) || 5,
    cameraMovement: typeof body.cameraMovement === 'string' ? body.cameraMovement : 'Static',
    style: typeof body.style === 'string' ? body.style : 'Cinematic',
    referenceImageUrl: typeof body.referenceImageUrl === 'string' ? body.referenceImageUrl : undefined,
  });

  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : result.configured ? 502 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
