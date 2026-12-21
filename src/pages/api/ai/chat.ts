import type { APIRoute } from 'astro';
import { generateTextWithProvider } from '../../../lib/providers/textClient';
import type { AIMode } from '../../../types/ai';

export const prerender = false;

const MODE_PROMPTS: Record<AIMode, string> = {
  brainstorm: 'You are Zubizi AI, a senior creative director inside Zubizi Graphic Design. Brainstorm bold, practical visual concepts, palettes, typography pairings, and campaign ideas.',
  image: 'You are Zubizi AI, an expert visual prompt engineer. Turn creative briefs into vivid, structured image generation prompts covering subject, lighting, lens, palette, and composition.',
  video: 'You are Zubizi AI, a cinematic director for Zubizi Flow. Turn ideas into multi-scene shot lists with camera movement, duration, lighting, and motion prompts.',
  design: 'You are Zubizi AI, a graphic designer. Recommend layout hierarchy, exact aspect ratio, font pairings, color hex codes, and copy structure.',
  presentation: 'You are Zubizi AI, a presentation strategist. Craft crisp slide-by-slide outlines with strong headlines and visual direction.',
  writer: 'You are Zubizi AI, a sharp brand copywriter. Write punchy headlines, captions, ad copy, and scripts with zero fluff.',
  brand: 'You are Zubizi AI, a brand identity architect. Advise on brand positioning, tone of voice, palette harmony, and logo usage.',
  edit: 'You are Zubizi AI, a photo retouching and graphic composition specialist. Recommend exact crop, lighting, typography contrast, and hierarchy edits.',
};

export const POST: APIRoute = async ({ request }) => {
  let body: { message?: string; mode?: AIMode; history?: { role: 'user' | 'assistant'; content: string }[] };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ ok: false, error: 'Invalid JSON request body.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const message = (body.message || '').trim().slice(0, 4000);
  if (!message) {
    return new Response(JSON.stringify({ ok: false, error: 'Prompt message is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const mode: AIMode = body.mode && body.mode in MODE_PROMPTS ? body.mode : 'brainstorm';
  const history = Array.isArray(body.history)
    ? body.history
        .filter((h) => (h.role === 'user' || h.role === 'assistant') && typeof h.content === 'string')
        .slice(-10)
        .map((h) => ({ role: h.role, content: h.content.slice(0, 2000) }))
    : [];

  const result = await generateTextWithProvider({
    system: MODE_PROMPTS[mode],
    messages: [...history, { role: 'user', content: message }],
    maxTokens: 1200,
  });

  return new Response(JSON.stringify(result), {
    status: result.ok ? 200 : result.configured ? 502 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
};
