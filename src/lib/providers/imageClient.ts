import { getProviderStatuses, getServerEnv } from './registry';

export interface ImageGenResult {
  ok: boolean;
  configured: boolean;
  provider?: string;
  images?: string[];
  error?: string;
}

export async function generateImageWithProvider(opts: {
  prompt: string;
  negativePrompt?: string;
  width: number;
  height: number;
  style?: string;
  count?: number;
}): Promise<ImageGenResult> {
  const status = getProviderStatuses();
  if (!status.image.configured || !status.image.activeProvider) {
    return {
      ok: false,
      configured: false,
      error:
        'No AI image provider is connected on the server. Configure LOCAL_SD_URL (local Automatic1111/ComfyUI), HUGGINGFACE_API_KEY, OPENAI_API_KEY, STABILITY_API_KEY, or REPLICATE_API_TOKEN in .env.',
    };
  }

  const provider = status.image.activeProvider;
  const fullPrompt = opts.style ? `${opts.prompt}, ${opts.style} style` : opts.prompt;
  const width = Math.max(256, Math.min(2048, Math.round(opts.width / 8) * 8));
  const height = Math.max(256, Math.min(2048, Math.round(opts.height / 8) * 8));

  try {
    if (provider === 'local-sd') {
      const base = getServerEnv('LOCAL_SD_URL').replace(/\/+$/, '');
      const res = await fetch(`${base}/sdapi/v1/txt2img`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: fullPrompt,
          negative_prompt: opts.negativePrompt || '',
          width,
          height,
          batch_size: Math.min(4, Math.max(1, opts.count || 1)),
          steps: 24,
        }),
      });
      if (!res.ok) throw new Error(`Local SD endpoint returned HTTP ${res.status}`);
      const data = await res.json();
      const images = Array.isArray(data?.images)
        ? data.images.map((b64: string) => (b64.startsWith('data:') ? b64 : `data:image/png;base64,${b64}`))
        : [];
      return { ok: true, configured: true, provider: 'Local SD WebUI', images };
    }

    if (provider === 'huggingface') {
      const key = getServerEnv('HUGGINGFACE_API_KEY');
      const model = getServerEnv('HUGGINGFACE_IMAGE_MODEL') || 'black-forest-labs/FLUX.1-schnell';
      const res = await fetch(`https://router.huggingface.co/hf-inference/models/${model}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inputs: fullPrompt,
          parameters: {
            negative_prompt: opts.negativePrompt || undefined,
            width,
            height,
          },
        }),
      });
      if (!res.ok) throw new Error(`Hugging Face returned HTTP ${res.status}`);
      const ct = res.headers.get('content-type') || 'image/png';
      const bytes = new Uint8Array(await res.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
      return {
        ok: true,
        configured: true,
        provider: 'Hugging Face Inference',
        images: [`data:${ct};base64,${btoa(bin)}`],
      };
    }

    if (provider === 'openai-image') {
      const key = getServerEnv('OPENAI_API_KEY');
      const model = getServerEnv('OPENAI_IMAGE_MODEL') || 'gpt-image-1';
      const size = width === height ? '1024x1024' : width > height ? '1536x1024' : '1024x1536';
      const res = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model,
          prompt: fullPrompt,
          n: Math.min(2, Math.max(1, opts.count || 1)),
          size,
        }),
      });
      if (!res.ok) throw new Error(`OpenAI Images returned HTTP ${res.status}`);
      const data = await res.json();
      const images = (data?.data || [])
        .map((item: { b64_json?: string; url?: string }) =>
          item.b64_json ? `data:image/png;base64,${item.b64_json}` : item.url || ''
        )
        .filter(Boolean);
      return { ok: true, configured: true, provider: 'OpenAI Images', images };
    }

    return {
      ok: false,
      configured: true,
      provider,
      error: `Adapter for ${provider} is ready. Supply a model-specific endpoint or switch to Hugging Face / OpenAI / Local SD.`,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider,
      error: err instanceof Error ? err.message : 'Image generation request failed.',
    };
  }
}
