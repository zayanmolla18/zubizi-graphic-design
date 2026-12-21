import type {
  DesignElement,
  DesignPage,
  DesignProject,
  GradientFill,
  IconElement,
  ImageElement,
  LineElement,
  PageBackground,
  PathElement,
  ProjectKind,
  ShadowStyle,
  ShapeElement,
  ShapeKind,
  StrokeStyle,
  TextElement,
} from '../../types/design';
import { EDITOR_ICONS } from './catalog';

export const createId = (prefix = 'el'): string =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const defaultShadow = (): ShadowStyle => ({
  enabled: false,
  color: 'rgba(15, 10, 32, 0.35)',
  blur: 18,
  offsetX: 0,
  offsetY: 8,
});

export const defaultStroke = (): StrokeStyle => ({
  color: '#1F1338',
  width: 0,
  dash: 'solid',
});

export const defaultBackground = (color = '#FFFFFF'): PageBackground => ({
  mode: 'solid',
  color,
  gradient: null,
  pattern: 'none',
});

export function createTextElement(overrides: Partial<TextElement> = {}): TextElement {
  return {
    id: createId('txt'),
    type: 'text',
    name: overrides.name || 'Text',
    x: 120,
    y: 120,
    width: 440,
    height: 90,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: 0,
    text: 'Edit this text',
    fontFamily: "'Plus Jakarta Sans', sans-serif",
    fontSize: 48,
    fontWeight: 700,
    fontStyle: 'normal',
    textDecoration: 'none',
    textAlign: 'left',
    lineHeight: 1.18,
    letterSpacing: 0,
    color: '#1F1338',
    gradient: null,
    padding: 0,
    ...overrides,
  };
}

export function createShapeElement(shape: ShapeKind, overrides: Partial<ShapeElement> = {}): ShapeElement {
  const isCircle = shape === 'circle';
  return {
    id: createId('shp'),
    type: 'shape',
    name: overrides.name || shape.replace('-', ' ').replace(/\b\w/g, (m) => m.toUpperCase()),
    x: 200,
    y: 200,
    width: isCircle ? 220 : shape === 'pill' ? 280 : 240,
    height: isCircle ? 220 : shape === 'pill' ? 96 : 180,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: shape === 'rounded-rect' ? 24 : shape === 'pill' ? 999 : 0,
    shape,
    fill: '#7C3AED',
    gradient: null,
    ...overrides,
  };
}

export function createLineElement(isArrow = false, overrides: Partial<LineElement> = {}): LineElement {
  return {
    id: createId(isArrow ? 'arr' : 'ln'),
    type: isArrow ? 'arrow' : 'line',
    name: overrides.name || (isArrow ? 'Arrow' : 'Line'),
    x: 180,
    y: 260,
    width: 320,
    height: 24,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: 0,
    color: '#1F1338',
    strokeWidth: 6,
    dash: 'solid',
    arrowStart: false,
    arrowEnd: isArrow,
    ...overrides,
  };
}

export function createImageElement(src: string, naturalW: number, naturalH: number, overrides: Partial<ImageElement> = {}): ImageElement {
  const ratio = naturalH > 0 ? naturalW / naturalH : 1;
  const w = Math.min(520, Math.max(220, naturalW));
  const h = Math.round(w / ratio);
  return {
    id: createId('img'),
    type: 'image',
    name: overrides.name || 'Image',
    x: 140,
    y: 140,
    width: w,
    height: h,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: 0,
    src,
    naturalWidth: naturalW,
    naturalHeight: naturalH,
    fit: 'cover',
    crop: { top: 0, right: 0, bottom: 0, left: 0, scale: 1, panX: 0, panY: 0 },
    filterBrightness: 1,
    filterContrast: 1,
    filterSaturate: 1,
    filterBlur: 0,
    filterGrayscale: 0,
    ...overrides,
  };
}

export function createIconElement(iconId: string, overrides: Partial<IconElement> = {}): IconElement {
  const def = EDITOR_ICONS.find((i) => i.id === iconId);
  return {
    id: createId('ico'),
    type: 'icon',
    name: overrides.name || def?.label || 'Icon',
    x: 240,
    y: 220,
    width: 110,
    height: 110,
    rotation: 0,
    opacity: 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: 0,
    iconId,
    fill: 'none',
    strokeColor: '#7C3AED',
    strokeWidth: 2,
    ...overrides,
  };
}

export function createPathElement(
  d: string,
  x: number,
  y: number,
  width: number,
  height: number,
  opts: Partial<PathElement> = {}
): PathElement {
  return {
    id: createId('drw'),
    type: 'path',
    name: opts.name || 'Drawing',
    x,
    y,
    width: Math.max(8, width),
    height: Math.max(8, height),
    rotation: 0,
    opacity: opts.highlighter ? 0.42 : 1,
    locked: false,
    hidden: false,
    shadow: defaultShadow(),
    stroke: defaultStroke(),
    cornerRadius: 0,
    d,
    viewBoxW: Math.max(8, width),
    viewBoxH: Math.max(8, height),
    strokeColor: '#7C3AED',
    strokeWidth: 6,
    fill: 'none',
    lineCap: 'round',
    ...opts,
  };
}

export function createEmptyPage(name = 'Page 1', bgColor = '#FFFFFF'): DesignPage {
  return {
    id: createId('pg'),
    name,
    background: defaultBackground(bgColor),
    elements: [],
    transition: 'fade',
  };
}

export function createProject(opts: {
  title?: string;
  kind?: ProjectKind;
  category?: string;
  width?: number;
  height?: number;
  pages?: DesignPage[];
  templateId?: string;
}): DesignProject {
  const now = new Date().toISOString();
  const kind = opts.kind || 'design';
  return {
    id: createId('prj'),
    title: opts.title || 'Untitled Design',
    kind,
    category: opts.category || (kind === 'presentation' ? 'Presentations' : kind === 'document' ? 'Documents' : 'Social Media'),
    width: opts.width || (kind === 'presentation' ? 1280 : 1080),
    height: opts.height || (kind === 'presentation' ? 720 : 1080),
    unit: 'px',
    pages: opts.pages && opts.pages.length ? structuredClone(opts.pages) : [createEmptyPage(kind === 'presentation' ? 'Slide 1' : 'Page 1')],
    templateId: opts.templateId,
    tags: [],
    favorite: false,
    trashed: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function escapeXml(s: string): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function gradientToCss(g: GradientFill | null | undefined, fallback = '#7C3AED'): string {
  if (!g || !g.stops?.length) return fallback;
  const stops = g.stops.map((s) => `${s.color} ${s.offset}%`).join(', ');
  if (g.type === 'radial') return `radial-gradient(circle, ${stops})`;
  return `linear-gradient(${g.angle}deg, ${stops})`;
}

export function shapeSvgGeometry(shape: ShapeKind, w: number, h: number, cornerRadius: number): string {
  switch (shape) {
    case 'rect':
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${Math.max(0, cornerRadius)}" ry="${Math.max(0, cornerRadius)}" />`;
    case 'rounded-rect':
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${Math.max(0, cornerRadius || Math.min(w, h) * 0.14)}" />`;
    case 'pill':
      return `<rect x="0" y="0" width="${w}" height="${h}" rx="${Math.min(w, h) / 2}" />`;
    case 'circle':
    case 'ellipse':
      return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}" />`;
    case 'triangle':
      return `<polygon points="${w / 2},0 ${w},${h} 0,${h}" />`;
    case 'diamond':
      return `<polygon points="${w / 2},0 ${w},${h / 2} ${w / 2},${h} 0,${h / 2}" />`;
    case 'pentagon':
      return `<polygon points="${w * 0.5},0 ${w},${h * 0.38} ${w * 0.81},${h} ${w * 0.19},${h} 0,${h * 0.38}" />`;
    case 'hexagon':
      return `<polygon points="${w * 0.25},0 ${w * 0.75},0 ${w},${h * 0.5} ${w * 0.75},${h} ${w * 0.25},${h} 0,${h * 0.5}" />`;
    case 'star': {
      const cx = w / 2, cy = h / 2;
      const pts: string[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (-Math.PI / 2) + (i * Math.PI) / 5;
        const r = i % 2 === 0 ? 0.5 : 0.21;
        pts.push(`${(cx + Math.cos(a) * w * r).toFixed(1)},${(cy + Math.sin(a) * h * r).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(' ')}" />`;
    }
    case 'heart':
      return `<path d="M ${w * 0.5} ${h * 0.92} C ${w * 0.15} ${h * 0.68}, 0 ${h * 0.42}, 0 ${h * 0.26} C 0 ${h * 0.08}, ${w * 0.16} 0, ${w * 0.3} 0 C ${w * 0.4} 0, ${w * 0.47} ${h * 0.06}, ${w * 0.5} ${h * 0.15} C ${w * 0.53} ${h * 0.06}, ${w * 0.6} 0, ${w * 0.7} 0 C ${w * 0.84} 0, ${w} ${h * 0.08}, ${w} ${h * 0.26} C ${w} ${h * 0.42}, ${w * 0.85} ${h * 0.68}, ${w * 0.5} ${h * 0.92} Z" />`;
    case 'speech-bubble':
      return `<path d="M ${w * 0.08} 0 H ${w * 0.92} Q ${w} 0 ${w} ${h * 0.12} V ${h * 0.68} Q ${w} ${h * 0.8} ${w * 0.92} ${h * 0.8} H ${w * 0.36} L ${w * 0.18} ${h} V ${h * 0.8} H ${w * 0.08} Q 0 ${h * 0.8} 0 ${h * 0.68} V ${h * 0.12} Q 0 0 ${w * 0.08} 0 Z" />`;
  }
}

export function dashArrayAttr(dash: 'solid' | 'dashed' | 'dotted', width: number): string {
  const sw = Math.max(1, width);
  if (dash === 'dashed') return `stroke-dasharray="${sw * 3.2} ${sw * 2}"`;
  if (dash === 'dotted') return `stroke-dasharray="${sw * 0.9} ${sw * 2.1}" stroke-linecap="round"`;
  return '';
}

function buildSvgGradientDef(id: string, g: GradientFill): string {
  const stops = g.stops
    .map((s) => `<stop offset="${s.offset}%" stop-color="${escapeXml(s.color)}" />`)
    .join('');
  if (g.type === 'radial') {
    return `<radialGradient id="${id}" cx="50%" cy="50%" r="70%">${stops}</radialGradient>`;
  }
  const rad = ((g.angle - 90) * Math.PI) / 180;
  const x1 = Math.round(50 - Math.cos(rad) * 50);
  const y1 = Math.round(50 - Math.sin(rad) * 50);
  const x2 = Math.round(50 + Math.cos(rad) * 50);
  const y2 = Math.round(50 + Math.sin(rad) * 50);
  return `<linearGradient id="${id}" x1="${x1}%" y1="${y1}%" x2="${x2}%" y2="${y2}%">${stops}</linearGradient>`;
}

export function wrapTextLines(text: string, maxCharsPerLine: number): string[] {
  const safeMax = Math.max(4, maxCharsPerLine);
  const result: string[] = [];
  for (const para of text.split('\n')) {
    if (!para) {
      result.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let line = '';
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      if (candidate.length > safeMax && line) {
        result.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) result.push(line);
  }
  return result;
}

export function renderElementSvgMarkup(el: DesignElement, defsOut: string[], interactive = false): string {
  if (el.hidden) return '';
  const cx = el.x + el.width / 2;
  const cy = el.y + el.height / 2;
  const transforms: string[] = [];
  if (el.rotation) transforms.push(`rotate(${el.rotation} ${cx} ${cy})`);
  transforms.push(`translate(${el.x} ${el.y})`);
  if (el.flipX || el.flipY) {
    transforms.push(`translate(${el.flipX ? el.width : 0} ${el.flipY ? el.height : 0}) scale(${el.flipX ? -1 : 1} ${el.flipY ? -1 : 1})`);
  }

  let filterAttr = '';
  if (el.shadow?.enabled) {
    const fid = `sh_${el.id}`;
    defsOut.push(
      `<filter id="${fid}" x="-40%" y="-40%" width="180%" height="180%"><feDropShadow dx="${el.shadow.offsetX}" dy="${el.shadow.offsetY}" stdDeviation="${Math.max(0.5, el.shadow.blur / 2)}" flood-color="${escapeXml(el.shadow.color)}"/></filter>`
    );
    filterAttr = `filter="url(#${fid})"`;
  }

  const pointerAttrs = interactive ? `data-el-id="${escapeXml(el.id)}" style="cursor:${el.locked ? 'not-allowed' : 'move'}"` : '';
  const opacityAttr = `opacity="${Math.max(0, Math.min(1, el.opacity))}"`;
  let body = '';

  if (el.type === 'shape') {
    let fillVal = escapeXml(el.fill);
    if (el.gradient) {
      const gid = `gr_${el.id}`;
      defsOut.push(buildSvgGradientDef(gid, el.gradient));
      fillVal = `url(#${gid})`;
    }
    const sw = Math.max(0, el.stroke?.width || 0);
    const strokeAttrs = sw > 0 ? `stroke="${escapeXml(el.stroke.color)}" stroke-width="${sw}" ${dashArrayAttr(el.stroke.dash, sw)}` : '';
    const geom = shapeSvgGeometry(el.shape, el.width, el.height, el.cornerRadius)
      .replace('/>', ` fill="${fillVal}" ${strokeAttrs} />`);
    body = geom;
  } else if (el.type === 'line' || el.type === 'arrow') {
    const midY = el.height / 2;
    const sw = Math.max(1, el.strokeWidth);
    const startPad = el.arrowStart ? sw * 2.1 : 0;
    const endPad = el.arrowEnd ? sw * 2.1 : 0;
    const col = escapeXml(el.color);
    let markers = '';
    if (el.arrowEnd) {
      markers += `<polygon points="${el.width},${midY} ${Math.max(0, el.width - sw * 3.1)},${midY - sw * 1.9} ${Math.max(0, el.width - sw * 3.1)},${midY + sw * 1.9}" fill="${col}" />`;
    }
    if (el.arrowStart) {
      markers += `<polygon points="0,${midY} ${Math.min(el.width, sw * 3.1)},${midY - sw * 1.9} ${Math.min(el.width, sw * 3.1)},${midY + sw * 1.9}" fill="${col}" />`;
    }
    body = `<rect x="0" y="0" width="${el.width}" height="${el.height}" fill="transparent" /><line x1="${startPad}" y1="${midY}" x2="${Math.max(startPad, el.width - endPad)}" y2="${midY}" stroke="${col}" stroke-width="${sw}" ${dashArrayAttr(el.dash, sw)} stroke-linecap="round" />${markers}`;
  } else if (el.type === 'icon') {
    const icon = EDITOR_ICONS.find((i) => i.id === el.iconId) || EDITOR_ICONS[0];
    body = `<rect x="0" y="0" width="${el.width}" height="${el.height}" fill="transparent" /><svg x="0" y="0" width="${el.width}" height="${el.height}" viewBox="0 0 24 24" fill="${escapeXml(el.fill)}" stroke="${escapeXml(el.strokeColor)}" stroke-width="${el.strokeWidth}" stroke-linecap="round" stroke-linejoin="round">${icon.path}</svg>`;
  } else if (el.type === 'path') {
    body = `<svg x="0" y="0" width="${el.width}" height="${el.height}" viewBox="0 0 ${el.viewBoxW} ${el.viewBoxH}" preserveAspectRatio="none"><path d="${escapeXml(el.d)}" fill="${escapeXml(el.fill)}" stroke="${escapeXml(el.strokeColor)}" stroke-width="${el.strokeWidth}" stroke-linecap="${el.lineCap}" stroke-linejoin="round" /></svg>`;
  } else if (el.type === 'image') {
    const clipId = `clip_${el.id}`;
    const c = el.crop || { top: 0, right: 0, bottom: 0, left: 0, scale: 1, panX: 0, panY: 0 };
    const cx0 = c.left * el.width;
    const cy0 = c.top * el.height;
    const cw = Math.max(4, el.width * (1 - c.left - c.right));
    const ch = Math.max(4, el.height * (1 - c.top - c.bottom));
    const rx = Math.max(0, el.cornerRadius);
    defsOut.push(`<clipPath id="${clipId}"><rect x="${cx0}" y="${cy0}" width="${cw}" height="${ch}" rx="${rx}" ry="${rx}" /></clipPath>`);
    const scale = Math.max(1, c.scale || 1);
    const iw = el.width * scale;
    const ih = el.height * scale;
    const ix = (el.width - iw) / 2 + (c.panX || 0) * el.width;
    const iy = (el.height - ih) / 2 + (c.panY || 0) * el.height;
    const par = el.fit === 'contain' ? 'xMidYMid meet' : el.fit === 'fill' ? 'none' : 'xMidYMid slice';
    const cssFilter = `brightness(${el.filterBrightness ?? 1}) contrast(${el.filterContrast ?? 1}) saturate(${el.filterSaturate ?? 1}) blur(${el.filterBlur ?? 0}px) grayscale(${el.filterGrayscale ?? 0})`;
    const sw = Math.max(0, el.stroke?.width || 0);
    const borderRect = sw > 0 ? `<rect x="${cx0}" y="${cy0}" width="${cw}" height="${ch}" rx="${rx}" ry="${rx}" fill="none" stroke="${escapeXml(el.stroke.color)}" stroke-width="${sw}" ${dashArrayAttr(el.stroke.dash, sw)} />` : '';
    body = `<g clip-path="url(#${clipId})"><image href="${escapeXml(el.src)}" x="${ix}" y="${iy}" width="${iw}" height="${ih}" preserveAspectRatio="${par}" style="filter:${cssFilter}" /></g>${borderRect}`;
  } else if (el.type === 'text') {
    const pad = el.padding || 0;
    const bgRect = el.backgroundColor
      ? `<rect x="0" y="0" width="${el.width}" height="${el.height}" rx="${Math.max(0, el.cornerRadius)}" fill="${escapeXml(el.backgroundColor)}" />`
      : '';
    let fillVal = escapeXml(el.color);
    if (el.gradient) {
      const gid = `tgr_${el.id}`;
      defsOut.push(buildSvgGradientDef(gid, el.gradient));
      fillVal = `url(#${gid})`;
    }
    const anchor = el.textAlign === 'center' ? 'middle' : el.textAlign === 'right' ? 'end' : 'start';
    const tx = el.textAlign === 'center' ? el.width / 2 : el.textAlign === 'right' ? el.width - pad : pad;
    const avgCharW = Math.max(4, el.fontSize * 0.54 + el.letterSpacing);
    const maxChars = Math.max(6, Math.floor((el.width - pad * 2) / avgCharW));
    const lines = wrapTextLines(el.text, maxChars);
    const lhPx = el.fontSize * (el.lineHeight || 1.18);
    const startY = pad + el.fontSize * 0.88;
    const tspans = lines
      .map((ln, idx) => `<tspan x="${tx}" y="${(startY + idx * lhPx).toFixed(1)}">${ln ? escapeXml(ln) : '&#160;'}</tspan>`)
      .join('');
    const hitRect = `<rect x="0" y="0" width="${el.width}" height="${el.height}" fill="transparent" />`;
    body = `${bgRect}${hitRect}<text fill="${fillVal}" font-family="${escapeXml(el.fontFamily)}" font-size="${el.fontSize}" font-weight="${el.fontWeight}" font-style="${el.fontStyle}" text-decoration="${el.textDecoration}" letter-spacing="${el.letterSpacing}px" text-anchor="${anchor}">${tspans}</text>`;
  }

  return `<g ${pointerAttrs} transform="${transforms.join(' ')}" ${opacityAttr} ${filterAttr}>${body}</g>`;
}

export function renderPageToSvgString(page: DesignPage, width: number, height: number, interactive = false): string {
  const defs: string[] = [];
  const bg = page.background || defaultBackground();
  let bgMarkup = `<rect width="${width}" height="${height}" fill="${escapeXml(bg.color || '#FFFFFF')}" />`;

  if (bg.mode === 'gradient' && bg.gradient) {
    const gid = `bg_grad_${page.id}`;
    defs.push(buildSvgGradientDef(gid, bg.gradient));
    bgMarkup = `<rect width="${width}" height="${height}" fill="url(#${gid})" />`;
  } else if (bg.mode === 'image' && bg.imageSrc) {
    bgMarkup += `<image href="${escapeXml(bg.imageSrc)}" x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="xMidYMid slice" opacity="${bg.imageOpacity ?? 1}" />`;
  }

  if (bg.pattern && bg.pattern !== 'none') {
    const pid = `bg_pat_${page.id}`;
    if (bg.pattern === 'dots') {
      defs.push(`<pattern id="${pid}" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2" fill="rgba(124,58,237,0.16)" /></pattern>`);
    } else if (bg.pattern === 'grid') {
      defs.push(`<pattern id="${pid}" width="40" height="40" patternUnits="userSpaceOnUse"><path d="M 40 0 L 0 0 0 40" fill="none" stroke="rgba(124,58,237,0.12)" stroke-width="1" /></pattern>`);
    } else if (bg.pattern === 'diagonal') {
      defs.push(`<pattern id="${pid}" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="20" stroke="rgba(124,58,237,0.1)" stroke-width="4" /></pattern>`);
    }
    bgMarkup += `<rect width="${width}" height="${height}" fill="url(#${pid})" />`;
  }

  const elsMarkup = page.elements.map((el) => renderElementSvgMarkup(el, defs, interactive)).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs>${defs.join('')}</defs>${bgMarkup}${elsMarkup}</svg>`;
}
