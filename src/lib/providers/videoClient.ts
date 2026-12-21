import { getProviderStatuses, getServerEnv } from './registry';

export interface VideoGenResult {
  ok: boolean;
  configured: boolean;
  provider?: string;
  jobId?: string;
  status?: 'queued' | 'processing' | 'completed' | 'failed';
  videoUrl?: string;
  error?: string;
}

export async function generateVideoWithProvider(opts: {
  mode: 'text-to-video' | 'image-to-video';
  prompt: string;
  aspectRatio: string;
  durationSec: number;
  cameraMovement?: string;
  style?: string;
  referenceImageUrl?: string;
}): Promise<VideoGenResult> {
  const status = getProviderStatuses();
  if (!status.video.configured || !status.video.activeProvider) {
    return {
      ok: false,
      configured: false,
      error:
        'No AI video provider is connected on the server. Configure RUNWAY_API_KEY, LUMA_API_KEY, or REPLICATE_API_TOKEN in .env to enable real video generation.',
    };
  }

  const provider = status.video.activeProvider;
  const fullPrompt = [
    opts.prompt,
    opts.style ? `Style: ${opts.style}` : '',
    opts.cameraMovement && opts.cameraMovement !== 'Static' ? `Camera movement: ${opts.cameraMovement}` : '',
  ]
    .filter(Boolean)
    .join('. ');

  try {
    if (provider === 'luma') {
      const key = getServerEnv('LUMA_API_KEY');
      const res = await fetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: fullPrompt,
          aspect_ratio: opts.aspectRatio,
          ...(opts.mode === 'image-to-video' && opts.referenceImageUrl
            ? { keyframes: { frame0: { type: 'image', url: opts.referenceImageUrl } } }
            : {}),
        }),
      });
      if (!res.ok) throw new Error(`Luma API returned HTTP ${res.status}`);
      const data = await res.json();
      return {
        ok: true,
        configured: true,
        provider: 'Luma Dream Machine',
        jobId: data.id,
        status: 'queued',
      };
    }

    if (provider === 'runway') {
      const key = getServerEnv('RUNWAY_API_KEY');
      const res = await fetch('https://api.dev.runwayml.com/v1/image_to_video', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${key}`,
          'X-Runway-Version': '2024-11-06',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: 'gen3a_turbo',
          promptText: fullPrompt,
          promptImage: opts.referenceImageUrl,
          duration: opts.durationSec >= 10 ? 10 : 5,
          ratio: opts.aspectRatio === '9:16' ? '768:1280' : '1280:768',
        }),
      });
      if (!res.ok) throw new Error(`Runway API returned HTTP ${res.status}`);
      const data = await res.json();
      return {
        ok: true,
        configured: true,
        provider: 'Runway',
        jobId: data.id,
        status: 'queued',
      };
    }

    return {
      ok: false,
      configured: true,
      provider,
      error: `Video adapter for ${provider} requires a configured model deployment version.`,
    };
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider,
      error: err instanceof Error ? err.message : 'Video provider request failed.',
    };
  }
}
