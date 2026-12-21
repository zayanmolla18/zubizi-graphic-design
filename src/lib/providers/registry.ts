import type { ProviderCapabilityStatus, ProvidersResponse } from '../../types/ai';

const env = (key: string): string => {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
  const fromProc = proc?.env?.[key];
  if (typeof fromProc === 'string' && fromProc.trim()) return fromProc.trim();
  const fromMeta = (import.meta as { env?: Record<string, string | undefined> }).env?.[key];
  if (typeof fromMeta === 'string' && fromMeta.trim()) return fromMeta.trim();
  return '';
};

export function getProviderStatuses(): ProvidersResponse {
  const openaiKey = env('OPENAI_API_KEY');
  const geminiKey = env('GEMINI_API_KEY');
  const anthropicKey = env('ANTHROPIC_API_KEY');
  const ollamaUrl = env('OLLAMA_BASE_URL');

  const stabilityKey = env('STABILITY_API_KEY');
  const replicateKey = env('REPLICATE_API_TOKEN');
  const hfKey = env('HUGGINGFACE_API_KEY');
  const localSdUrl = env('LOCAL_SD_URL');

  const runwayKey = env('RUNWAY_API_KEY');
  const lumaKey = env('LUMA_API_KEY');

  const textProviders: ProviderCapabilityStatus[] = [
    {
      id: 'ollama',
      name: 'Ollama (Local / Free)',
      kind: 'text',
      configured: Boolean(ollamaUrl),
      envVars: ['OLLAMA_BASE_URL', 'OLLAMA_MODEL'],
      isLocal: true,
      model: env('OLLAMA_MODEL') || 'llama3.2',
      notes: 'Run open-source language models locally on your own hardware with no per-token API charges.',
      docsUrl: 'https://ollama.com',
    },
    {
      id: 'gemini',
      name: 'Google Gemini API',
      kind: 'text',
      configured: Boolean(geminiKey),
      envVars: ['GEMINI_API_KEY', 'GEMINI_MODEL'],
      model: env('GEMINI_MODEL') || 'gemini-2.5-flash',
      notes: 'Server-side Gemini integration for Zubizi AI chat, layout briefs, scripts, and writing.',
      docsUrl: 'https://ai.google.dev/gemini-api/docs',
    },
    {
      id: 'openai',
      name: 'OpenAI API',
      kind: 'text',
      configured: Boolean(openaiKey),
      envVars: ['OPENAI_API_KEY', 'OPENAI_MODEL'],
      model: env('OPENAI_MODEL') || 'gpt-4o-mini',
      notes: 'Connect OpenAI Chat Completions for Zubizi AI creative workflows.',
      docsUrl: 'https://platform.openai.com/docs',
    },
    {
      id: 'anthropic',
      name: 'Anthropic Claude API',
      kind: 'text',
      configured: Boolean(anthropicKey),
      envVars: ['ANTHROPIC_API_KEY', 'ANTHROPIC_MODEL'],
      model: env('ANTHROPIC_MODEL') || 'claude-3-5-sonnet-latest',
      notes: 'Connect Anthropic Messages API for creative copywriting and structured design briefs.',
      docsUrl: 'https://docs.anthropic.com',
    },
  ];

  const imageProviders: ProviderCapabilityStatus[] = [
    {
      id: 'local-sd',
      name: 'Local SD WebUI / ComfyUI Bridge',
      kind: 'image',
      configured: Boolean(localSdUrl),
      envVars: ['LOCAL_SD_URL'],
      isLocal: true,
      notes: 'Point to a local Automatic1111/SD-WebUI compatible endpoint (/sdapi/v1/txt2img) for self-hosted generation.',
      docsUrl: 'https://github.com/AUTOMATIC1111/stable-diffusion-webui/wiki/API',
    },
    {
      id: 'huggingface',
      name: 'Hugging Face Inference',
      kind: 'image',
      configured: Boolean(hfKey),
      envVars: ['HUGGINGFACE_API_KEY', 'HUGGINGFACE_IMAGE_MODEL'],
      model: env('HUGGINGFACE_IMAGE_MODEL') || 'black-forest-labs/FLUX.1-schnell',
      notes: 'Uses Hugging Face Router Inference API. Rate limits and credits depend on your Hugging Face plan.',
      docsUrl: 'https://huggingface.co/docs/inference-providers',
    },
    {
      id: 'openai-image',
      name: 'OpenAI Images',
      kind: 'image',
      configured: Boolean(openaiKey),
      envVars: ['OPENAI_API_KEY', 'OPENAI_IMAGE_MODEL'],
      model: env('OPENAI_IMAGE_MODEL') || 'gpt-image-1',
      notes: 'Server-side OpenAI image generation (paid API usage billed to your key).',
      docsUrl: 'https://platform.openai.com/docs/guides/images',
    },
    {
      id: 'stability',
      name: 'Stability AI',
      kind: 'image',
      configured: Boolean(stabilityKey),
      envVars: ['STABILITY_API_KEY'],
      notes: 'Adapter ready for Stability Core REST API (credits billed by Stability AI).',
      docsUrl: 'https://platform.stability.ai/docs/api-reference',
    },
    {
      id: 'replicate-image',
      name: 'Replicate Image Models',
      kind: 'image',
      configured: Boolean(replicateKey),
      envVars: ['REPLICATE_API_TOKEN'],
      notes: 'Adapter ready for Replicate-hosted diffusion models.',
      docsUrl: 'https://replicate.com/docs',
    },
  ];

  const videoProviders: ProviderCapabilityStatus[] = [
    {
      id: 'runway',
      name: 'Runway API',
      kind: 'video',
      configured: Boolean(runwayKey),
      envVars: ['RUNWAY_API_KEY'],
      notes: 'Text/image-to-video generation adapter (requires active Runway API billing).',
      docsUrl: 'https://docs.dev.runwayml.com',
    },
    {
      id: 'luma',
      name: 'Luma Dream Machine API',
      kind: 'video',
      configured: Boolean(lumaKey),
      envVars: ['LUMA_API_KEY'],
      notes: 'Cinematic video generation adapter (requires Luma API credits).',
      docsUrl: 'https://docs.lumalabs.ai',
    },
    {
      id: 'replicate-video',
      name: 'Replicate Video Models',
      kind: 'video',
      configured: Boolean(replicateKey),
      envVars: ['REPLICATE_API_TOKEN'],
      notes: 'Connect Replicate video generation models via server token.',
      docsUrl: 'https://replicate.com/docs',
    },
  ];

  const activeText = textProviders.find((p) => p.configured)?.id ?? null;
  const activeImage = imageProviders.find((p) => p.configured)?.id ?? null;
  const activeVideo = videoProviders.find((p) => p.configured)?.id ?? null;

  return {
    text: { configured: Boolean(activeText), activeProvider: activeText, providers: textProviders },
    image: { configured: Boolean(activeImage), activeProvider: activeImage, providers: imageProviders },
    video: { configured: Boolean(activeVideo), activeProvider: activeVideo, providers: videoProviders },
    checkedAt: new Date().toISOString(),
  };
}

export function getServerEnv(key: string): string {
  return env(key);
}
