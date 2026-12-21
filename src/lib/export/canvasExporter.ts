import type { DesignPage, DesignProject } from '../../types/design';
import { renderPageToSvgString } from '../editor/defaults';

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function safeFileName(title: string, ext: string): string {
  const base = (title || 'zubizi-design')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'zubizi-design';
  return `${base}.${ext}`;
}

export async function renderPageToCanvas(
  page: DesignPage,
  width: number,
  height: number,
  scale = 2
): Promise<HTMLCanvasElement> {
  if (document.fonts?.ready) {
    await document.fonts.ready;
  }
  const svgStr = renderPageToSvgString(page, width, height, false);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const svgUrl = URL.createObjectURL(svgBlob);

  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Failed to rasterize SVG design onto canvas.'));
      img.src = svgUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * scale));
    canvas.height = Math.max(1, Math.round(height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(svgUrl);
  }
}

export async function exportPagePng(page: DesignPage, width: number, height: number, title: string, scale = 2): Promise<void> {
  const canvas = await renderPageToCanvas(page, width, height, scale);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), 'image/png')
  );
  triggerDownload(blob, safeFileName(title, 'png'));
}

export async function exportPageJpeg(page: DesignPage, width: number, height: number, title: string, scale = 2, quality = 0.92): Promise<void> {
  const canvas = await renderPageToCanvas(page, width, height, scale);
  const blob = await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('JPEG encode failed'))), 'image/jpeg', quality)
  );
  triggerDownload(blob, safeFileName(title, 'jpg'));
}

export function exportPageSvg(page: DesignPage, width: number, height: number, title: string): void {
  const svgStr = renderPageToSvgString(page, width, height, false);
  const blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n${svgStr}`], {
    type: 'image/svg+xml;charset=utf-8',
  });
  triggerDownload(blob, safeFileName(title, 'svg'));
}

export function exportProjectJson(project: DesignProject): void {
  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
  triggerDownload(blob, safeFileName(project.title, 'zubizi.json'));
}

// Pure zero-dependency multi-page PDF 1.4 writer embedding rasterized JPEG pages
function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function buildPdfBlobFromJpegs(
  pages: { bytes: Uint8Array; pixelW: number; pixelH: number; ptW: number; ptH: number }[]
): Promise<Blob> {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0];
  let cursor = 0;

  const pushStr = (s: string) => {
    const b = enc.encode(s);
    chunks.push(b);
    cursor += b.length;
  };
  const pushBytes = (b: Uint8Array) => {
    chunks.push(b);
    cursor += b.length;
  };

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object 1: Catalog, Object 2: Pages
  const pageObjNums: number[] = [];
  const objects: (() => void)[] = [];

  const reserveObj = (): number => objects.length + 1;
  objects.push(() => {}); // 1 catalog placeholder
  objects.push(() => {}); // 2 pages placeholder

  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    const imgNum = reserveObj() + 1;
    const contentNum = imgNum + 1;
    const pageNum = contentNum + 1;
    void imgNum;

    const realImgNum = objects.length + 1;
    objects.push(() => {
      pushStr(
        `${realImgNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.pixelW} /Height ${p.pixelH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`
      );
      pushBytes(p.bytes);
      pushStr('\nendstream\nendobj\n');
    });

    const contentStream = `q\n${p.ptW.toFixed(2)} 0 0 ${p.ptH.toFixed(2)} 0 0 cm\n/Im${i} Do\nQ\n`;
    const realContentNum = objects.length + 1;
    objects.push(() => {
      pushStr(`${realContentNum} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);
    });

    const realPageNum = objects.length + 1;
    pageObjNums.push(realPageNum);
    objects.push(() => {
      pushStr(
        `${realPageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.ptW.toFixed(2)} ${p.ptH.toFixed(2)}] /Resources << /XObject << /Im${i} ${realImgNum} 0 R >> >> /Contents ${realContentNum} 0 R >>\nendobj\n`
      );
    });
  }

  objects[0] = () => {
    pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  };
  objects[1] = () => {
    pushStr(`2 0 obj\n<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pageObjNums.length} >>\nendobj\n`);
  };

  for (let i = 0; i < objects.length; i++) {
    offsets.push(cursor);
    objects[i]();
  }

  const xrefOffset = cursor;
  pushStr(`xref\n0 ${objects.length + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= objects.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  return new Blob(chunks as BlobPart[], { type: 'application/pdf' });
}

export async function exportProjectPdf(project: DesignProject, scale = 1.5): Promise<void> {
  const rendered: { bytes: Uint8Array; pixelW: number; pixelH: number; ptW: number; ptH: number }[] = [];
  // Scale PDF page dimensions to comfortable print points (max dimension 842pt = A4 height)
  const factor = Math.min(0.75, 842 / Math.max(project.width, project.height));
  const ptW = project.width * factor;
  const ptH = project.height * factor;

  for (const page of project.pages) {
    const canvas = await renderPageToCanvas(page, project.width, project.height, scale);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.9);
    rendered.push({
      bytes: dataUrlToBytes(jpegUrl),
      pixelW: canvas.width,
      pixelH: canvas.height,
      ptW,
      ptH,
    });
  }

  const blob = await buildPdfBlobFromJpegs(rendered);
  triggerDownload(blob, safeFileName(project.title, 'pdf'));
}

export function exportBlobDownload(blob: Blob, filename: string): void {
  triggerDownload(blob, filename);
}
