// Real browser-side motion video & storyboard animatic renderer using
// native HTML5 Canvas 2D + captureStream(30) + MediaRecorder.
// Note: This creates real downloadable .webm motion videos locally (NOT cloud AI generation).

export interface MotionClipInput {
  title: string;
  caption?: string;
  imageUrl?: string;
  aspectRatio: string;
  durationSec: number;
  cameraMovement: string;
  style: string;
  showTextOverlay?: boolean;
}

const RATIO_DIMS: Record<string, [number, number]> = {
  '16:9': [1280, 720],
  '9:16': [720, 1280],
  '1:1': [960, 960],
  '4:5': [864, 1080],
  '3:2': [1080, 720],
};

const STYLE_PALETTES: Record<string, [string, string, string]> = {
  Cinematic: ['#160d29', '#201439', '#ed6126'],
  Photorealistic: ['#1b1e28', '#2c3040', '#d97706'],
  '3D Render': ['#120f24', '#312e81', '#38bdf8'],
  'Luxury Commercial': ['#140f17', '#201439', '#f59e0b'],
  Editorial: ['#222222', '#35254d', '#ed6126'],
  Anime: ['#1a1033', '#6d28d9', '#ec4899'],
  'Neon Cyberpunk': ['#0b0718', '#3b0764', '#22d3ee'],
  'Minimalist Studio': ['#f0f0f0', '#e5e1ee', '#ed6126'],
  Documentary: ['#1f1f1f', '#363636', '#ed6126'],
  Illustration: ['#201439', '#3b1d87', '#ed6126'],
};

function wrapCanvasText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 4);
}

async function loadImage(url?: string): Promise<HTMLImageElement | null> {
  if (!url) return null;
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

export async function renderMotionVideoWebm(
  clips: MotionClipInput[],
  onProgress?: (pct: number, label: string) => void
): Promise<{ blob: Blob; url: string; mimeType: string; width: number; height: number; durationSec: number }> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('This browser does not support MediaRecorder WebM video export.');
  }
  const first = clips[0];
  if (!first) throw new Error('No clips provided.');

  const [width, height] = RATIO_DIMS[first.aspectRatio] || [1280, 720];
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const loadedImgs = await Promise.all(clips.map((c) => loadImage(c.imageUrl)));
  const fps = 30;
  const stream = canvas.captureStream(fps);

  const preferredTypes = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || 'video/webm';
  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) chunks.push(e.data); };

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
    recorder.onerror = () => reject(new Error('Video recording failed.'));
  });

  recorder.start();

  const totalDuration = clips.reduce((sum, c) => sum + Math.max(1, Math.min(15, c.durationSec || 5)), 0);
  const startAll = performance.now();
  const totalMs = totalDuration * 1000;

  for (let ci = 0; ci < clips.length; ci++) {
    const clip = clips[ci];
    const img = loadedImgs[ci];
    const dur = Math.max(1, Math.min(15, clip.durationSec || 5));
    const clipMs = dur * 1000;
    const clipStart = performance.now();
    const [bgA, bgB, accent] = STYLE_PALETTES[clip.style] || STYLE_PALETTES.Cinematic;
    const isLight = clip.style === 'Minimalist Studio';
    let f = 0;

    while (true) {
      const elapsedClip = performance.now() - clipStart;
      const t = Math.min(1, elapsedClip / clipMs);
      const e = easeInOut(t);
      const elapsedSec = elapsedClip / 1000;

      // Compute real smooth camera transform
      let scale = 1.04;
      let tx = 0;
      let ty = 0;
      let rot = 0;
      switch (clip.cameraMovement) {
        case 'Dolly In': scale = 1.0 + e * 0.22; break;
        case 'Dolly Out': scale = 1.24 - e * 0.22; break;
        case 'Pan Left': scale = 1.18; tx = (0.5 - e) * width * 0.1; break;
        case 'Pan Right': scale = 1.18; tx = (e - 0.5) * width * 0.1; break;
        case 'Tilt Up': scale = 1.18; ty = (0.5 - e) * height * 0.1; break;
        case 'Tilt Down': scale = 1.18; ty = (e - 0.5) * height * 0.1; break;
        case 'Orbit': scale = 1.18; tx = Math.sin(e * Math.PI) * width * 0.04; rot = (e - 0.5) * 0.035; break;
        case 'Crane Up': scale = 1.16 - e * 0.08; ty = (0.5 - e) * height * 0.09; break;
        case 'Handheld Tracking':
          scale = 1.14;
          tx = Math.sin(t * Math.PI * 5) * width * 0.008;
          ty = Math.cos(t * Math.PI * 4) * height * 0.008;
          rot = Math.sin(t * Math.PI * 3) * 0.007;
          break;
        default: scale = 1.02; break;
      }

      ctx.save();
      ctx.fillStyle = bgA;
      ctx.fillRect(0, 0, width, height);

      // Animated backdrop / image layer
      ctx.translate(width / 2 + tx, height / 2 + ty);
      ctx.rotate(rot);
      ctx.scale(scale, scale);

      if (img) {
        const imgAspect = img.naturalWidth / Math.max(1, img.naturalHeight);
        const canvasAspect = width / height;
        let dw = width;
        let dh = height;
        if (imgAspect > canvasAspect) {
          dh = height;
          dw = dh * imgAspect;
        } else {
          dw = width;
          dh = dw / imgAspect;
        }
        ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
      } else {
        const grad = ctx.createLinearGradient(-width / 2, -height / 2, width / 2, height / 2);
        grad.addColorStop(0, bgA);
        grad.addColorStop(0.55, bgB);
        grad.addColorStop(1, bgA);
        ctx.fillStyle = grad;
        ctx.fillRect(-width / 2, -height / 2, width, height);

        // Moving atmospheric light orbs
        const orbX = Math.sin(t * Math.PI * 1.4 + ci) * width * 0.25;
        const orbY = Math.cos(t * Math.PI * 1.2 + ci) * height * 0.18;
        const rg = ctx.createRadialGradient(orbX, orbY, 20, orbX, orbY, Math.max(width, height) * 0.45);
        rg.addColorStop(0, `${accent}55`);
        rg.addColorStop(1, 'transparent');
        ctx.fillStyle = rg;
        ctx.fillRect(-width / 2, -height / 2, width, height);

        // Subtle animated diagonal light sweep
        const sweepX = -width * 0.8 + e * width * 1.6;
        const sg = ctx.createLinearGradient(sweepX - 180, -height / 2, sweepX + 180, height / 2);
        sg.addColorStop(0, 'transparent');
        sg.addColorStop(0.5, isLight ? 'rgba(32,20,57,0.06)' : 'rgba(255,255,255,0.08)');
        sg.addColorStop(1, 'transparent');
        ctx.fillStyle = sg;
        ctx.fillRect(-width / 2, -height / 2, width, height);
      }
      ctx.restore();

      // Subtle vignette for cinematic legibility
      const vig = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.28, width / 2, height / 2, Math.max(width, height) * 0.72);
      vig.addColorStop(0, 'transparent');
      vig.addColorStop(1, isLight ? 'rgba(32,20,57,0.16)' : 'rgba(0,0,0,0.48)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, width, height);

      // Kinetic title / prompt text overlay (fade in + gentle rise)
      if (clip.showTextOverlay !== false) {
        const textAlpha = Math.min(1, elapsedSec / 0.45) * Math.min(1, (dur - elapsedSec) / 0.35);
        const rise = (1 - Math.min(1, elapsedSec / 0.7)) * 22;
        ctx.save();
        ctx.globalAlpha = Math.max(0, textAlpha);

        const padX = Math.round(width * 0.08);
        const fg = isLight ? '#201439' : '#FFFFFF';
        const subFg = isLight ? '#453e52' : 'rgba(240,240,240,0.88)';

        ctx.fillStyle = accent;
        ctx.fillRect(padX, height * 0.56 + rise - 46, 56, 6);

        const titleSize = Math.round(Math.min(width, height) * 0.068);
        ctx.font = `800 ${titleSize}px 'Raleway', system-ui, sans-serif`;
        ctx.fillStyle = fg;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        const titleLines = wrapCanvasText(ctx, clip.title, width - padX * 2);
        let yCursor = height * 0.56 + rise - 24;
        for (const ln of titleLines) {
          ctx.fillText(ln, padX, yCursor);
          yCursor += titleSize * 1.12;
        }

        if (clip.caption) {
          const capSize = Math.round(Math.min(width, height) * 0.03);
          ctx.font = `500 ${capSize}px 'Raleway', system-ui, sans-serif`;
          ctx.fillStyle = subFg;
          const capLines = wrapCanvasText(ctx, clip.caption, width - padX * 2).slice(0, 2);
          yCursor += 8;
          for (const ln of capLines) {
            ctx.fillText(ln, padX, yCursor);
            yCursor += capSize * 1.3;
          }
        }
        ctx.restore();
      }

      // Cross-fade edges between scenes
      const fadeSec = Math.min(0.35, dur / 4);
      let blackAlpha = 0;
      if (elapsedSec < fadeSec) blackAlpha = 1 - elapsedSec / fadeSec;
      else if (dur - elapsedSec < fadeSec) blackAlpha = 1 - (dur - elapsedSec) / fadeSec;
      if (blackAlpha > 0) {
        ctx.fillStyle = `rgba(12,8,20,${blackAlpha.toFixed(2)})`;
        ctx.fillRect(0, 0, width, height);
      }

      // Small honest scene label in top-left corner
      ctx.save();
      ctx.font = `600 ${Math.round(Math.min(width, height) * 0.02)}px 'Raleway', sans-serif`;
      ctx.fillStyle = isLight ? 'rgba(32,20,57,0.7)' : 'rgba(240,240,240,0.68)';
      ctx.fillText(`ZUBIZI MOTION · SCENE ${ci + 1}/${clips.length} · ${clip.cameraMovement.toUpperCase()}`, Math.round(width * 0.08), Math.round(height * 0.07));
      ctx.restore();

      const overallPct = Math.min(99, Math.round(((performance.now() - startAll) / totalMs) * 100));
      if (f % 2 === 0 || t >= 1) {
        onProgress?.(overallPct, `Rendering scene ${ci + 1}/${clips.length}…`);
      }
      if (t >= 1) break;
      f++;
      await new Promise((r) => requestAnimationFrame(r));
    }
  }

  recorder.stop();
  const blob = await done;
  onProgress?.(100, 'Video ready!');
  return {
    blob,
    url: URL.createObjectURL(blob),
    mimeType,
    width,
    height,
    durationSec: totalDuration,
  };
}
