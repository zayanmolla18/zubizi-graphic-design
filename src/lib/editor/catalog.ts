import type { FormatPreset, GradientFill } from '../../types/design';

export const FORMAT_PRESETS: FormatPreset[] = [
  { id: 'ig-post', label: 'Instagram Post', category: 'Social Media', width: 1080, height: 1080, kind: 'design', icon: 'square', description: 'Square feed graphic' },
  { id: 'ig-story', label: 'Instagram Story', category: 'Social Media', width: 1080, height: 1920, kind: 'design', icon: 'portrait', description: 'Vertical 9:16 story & reel cover' },
  { id: 'yt-thumb', label: 'YouTube Thumbnail', category: 'YouTube', width: 1280, height: 720, kind: 'design', icon: 'video', description: 'High-CTR video thumbnail' },
  { id: 'yt-banner', label: 'YouTube Banner', category: 'YouTube', width: 2560, height: 1440, kind: 'design', icon: 'wide', description: 'Channel header art' },
  { id: 'fb-cover', label: 'Facebook Cover', category: 'Social Media', width: 1640, height: 624, kind: 'design', icon: 'banner', description: 'Page cover photo' },
  { id: 'fb-post', label: 'Facebook Post', category: 'Social Media', width: 1200, height: 630, kind: 'design', icon: 'landscape', description: 'Shared post & link card' },
  { id: 'logo', label: 'Logo', category: 'Business', width: 800, height: 800, kind: 'design', icon: 'spark', description: 'Brand mark & wordmark canvas' },
  { id: 'business-card', label: 'Business Card', category: 'Print Design', width: 1050, height: 600, kind: 'design', icon: 'card', description: '3.5 × 2 in at 300 DPI' },
  { id: 'poster', label: 'Poster', category: 'Print Design', width: 1200, height: 1600, kind: 'design', icon: 'poster', description: 'Event & campaign poster' },
  { id: 'flyer', label: 'Flyer', category: 'Marketing', width: 1275, height: 1650, kind: 'design', icon: 'doc', description: 'US Letter promo flyer' },
  { id: 'presentation', label: 'Presentation', category: 'Presentations', width: 1280, height: 720, kind: 'presentation', icon: 'slides', description: '16:9 slide deck' },
  { id: 'resume', label: 'Resume', category: 'Documents', width: 1240, height: 1754, kind: 'document', icon: 'doc', description: 'A4 modern resume' },
  { id: 'certificate', label: 'Certificate', category: 'Education', width: 1754, height: 1240, kind: 'design', icon: 'award', description: 'A4 landscape certificate' },
  { id: 'invitation', label: 'Invitation', category: 'Events', width: 1080, height: 1512, kind: 'design', icon: 'mail', description: '5 × 7 in event invite' },
  { id: 'brochure', label: 'Brochure', category: 'Print Design', width: 1650, height: 1275, kind: 'design', icon: 'book', description: 'Tri-fold brochure spread' },
  { id: 'web-graphic', label: 'Website Graphics', category: 'Marketing', width: 1440, height: 600, kind: 'design', icon: 'globe', description: 'Hero banner & UI graphics' },
  { id: 'product-ad', label: 'Product Advertisement', category: 'Advertising', width: 1080, height: 1350, kind: 'design', icon: 'bag', description: '4:5 paid social ad' },
  { id: 'custom', label: 'Custom Size', category: 'Custom', width: 1080, height: 1080, kind: 'design', icon: 'ruler', description: 'Any pixel dimensions' },
];

export const TEMPLATE_CATEGORIES = [
  'All',
  'Social Media',
  'Business',
  'Marketing',
  'Education',
  'Events',
  'Personal',
  'YouTube',
  'Instagram',
  'Presentations',
  'Documents',
  'Print Design',
  'Advertising',
];

export const FONT_OPTIONS: { label: string; value: string; category: string }[] = [
  { label: 'Raleway', value: "'Raleway', sans-serif", category: 'Zubizi Brand' },
  { label: 'Plus Jakarta Sans', value: "'Plus Jakarta Sans', sans-serif", category: 'Modern Sans' },
  { label: 'Inter', value: "'Inter', sans-serif", category: 'Clean UI' },
  { label: 'Space Grotesk', value: "'Space Grotesk', sans-serif", category: 'Geometric' },
  { label: 'Bebas Neue', value: "'Bebas Neue', sans-serif", category: 'Display Bold' },
  { label: 'Playfair Display', value: "'Playfair Display', serif", category: 'Luxury Serif' },
  { label: 'Lora', value: "'Lora', serif", category: 'Editorial Serif' },
  { label: 'JetBrains Mono', value: "'JetBrains Mono', monospace", category: 'Monospace' },
  { label: 'System Sans', value: 'system-ui, sans-serif', category: 'System' },
  { label: 'Georgia Serif', value: 'Georgia, serif', category: 'Classic' },
];

export const COLOR_SWATCHES = [
  '#1F1338', '#4F46E5', '#6D28D9', '#7C3AED', '#A78BFA', '#38BDF8',
  '#ED6126', '#F97316', '#FACC15', '#10B981', '#EC4899', '#EF4444',
  '#0F172A', '#334155', '#64748B', '#CBD5E1', '#F5F3FF', '#FFFFFF',
];

export const GRADIENT_PRESETS: { name: string; gradient: GradientFill }[] = [
  { name: 'Zubizi Midnight', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#1F1338' }, { offset: 55, color: '#6D28D9' }, { offset: 100, color: '#38BDF8' }] } },
  { name: 'Spark Sunset', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#ED6126' }, { offset: 100, color: '#7C3AED' }] } },
  { name: 'Electric Indigo', gradient: { type: 'linear', angle: 120, stops: [{ offset: 0, color: '#312E81' }, { offset: 100, color: '#6366F1' }] } },
  { name: 'Aurora Mint', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#0F766E' }, { offset: 100, color: '#38BDF8' }] } },
  { name: 'Velvet Rose', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#4C1D95' }, { offset: 100, color: '#EC4899' }] } },
  { name: 'Warm Peach', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#FFF1EB' }, { offset: 100, color: '#FCE7F3' }] } },
  { name: 'Soft Lavender', gradient: { type: 'linear', angle: 135, stops: [{ offset: 0, color: '#EDE9FE' }, { offset: 100, color: '#E0F2FE' }] } },
  { name: 'Studio Halo', gradient: { type: 'radial', angle: 0, stops: [{ offset: 0, color: '#6D28D9' }, { offset: 100, color: '#0C0818' }] } },
];

export interface EditorIconDef {
  id: string;
  label: string;
  path: string; // inner SVG markup in 24x24 viewBox
}

export const EDITOR_ICONS: EditorIconDef[] = [
  { id: 'sparkles', label: 'Sparkles', path: '<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3v4M21 5h-4M5 17v3M6.5 18.5h-3"/>' },
  { id: 'star', label: 'Star', path: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>' },
  { id: 'heart', label: 'Heart', path: '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>' },
  { id: 'bolt', label: 'Lightning', path: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/>' },
  { id: 'crown', label: 'Crown', path: '<path d="M2 18L4 7l5 4 3-6 3 6 5-4 2 11H2z"/><path d="M4 21h16"/>' },
  { id: 'check', label: 'Check Badge', path: '<circle cx="12" cy="12" r="10"/><path d="M8 12l3 3 5-6"/>' },
  { id: 'camera', label: 'Camera', path: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>' },
  { id: 'play', label: 'Play', path: '<circle cx="12" cy="12" r="10"/><polygon points="10 8 16 12 10 16 10 8"/>' },
  { id: 'megaphone', label: 'Megaphone', path: '<path d="M3 11l18-5v12L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/>' },
  { id: 'rocket', label: 'Rocket', path: '<path d="M12 2c3.5 3.5 5 8 5 12H7c0-4 1.5-8.5 5-12z"/><path d="M7 14l-3 3v3l4-2M17 14l3 3v3l-4-2M12 14v7"/>' },
  { id: 'award', label: 'Award', path: '<circle cx="12" cy="8" r="6"/><path d="M15.48 12.89L17 22l-5-3-5 3 1.52-9.11"/>' },
  { id: 'location', label: 'Pin', path: '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>' },
  { id: 'globe', label: 'Globe', path: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>' },
  { id: 'mail', label: 'Mail', path: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>' },
  { id: 'phone', label: 'Phone', path: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z"/>' },
  { id: 'bag', label: 'Shopping Bag', path: '<path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>' },
  { id: 'flame', label: 'Flame', path: '<path d="M12 2c.5 4 4 5.5 4 10a4 4 0 1 1-8 0c0-1.5.5-2.8 1.5-4 0 2 1.5 2.5 1.5 2.5S11 6 12 2z"/>' },
  { id: 'music', label: 'Music', path: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>' },
  { id: 'calendar', label: 'Calendar', path: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>' },
  { id: 'shield', label: 'Shield', path: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>' },
  { id: 'sun', label: 'Sun', path: '<circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/>' },
  { id: 'quote', label: 'Quote', path: '<path d="M3 21c3 0 7-1 7-8V5H4v6h3c0 2-1 4-4 5v5zM14 21c3 0 7-1 7-8V5h-6v6h3c0 2-1 4-4 5v5z"/>' },
  { id: 'trending', label: 'Growth', path: '<path d="M23 6l-9.5 9.5-5-5L1 18"/><path d="M17 6h6v6"/>' },
  { id: 'layers', label: 'Layers', path: '<polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/>' },
];

export interface StockArtworkDef {
  id: string;
  label: string;
  tags: string;
  width: number;
  height: number;
  dataUrl: string;
}

const svgToDataUrl = (svg: string): string =>
  `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;

// Original, license-free procedural vector artworks for the Photos panel (zero external dependencies/copyright)
export const STOCK_ARTWORKS: StockArtworkDef[] = [
  {
    id: 'art-aurora',
    label: 'Aurora Mesh',
    tags: 'abstract purple blue gradient',
    width: 1200,
    height: 800,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#140b29"/><stop offset="50%" stop-color="#3b1d87"/><stop offset="100%" stop-color="#0ea5e9"/></linearGradient><radialGradient id="g1" cx="25%" cy="30%" r="45%"><stop offset="0%" stop-color="#ed6126" stop-opacity="0.75"/><stop offset="100%" stop-color="#ed6126" stop-opacity="0"/></radialGradient><radialGradient id="g2" cx="80%" cy="70%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity="0.8"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs><rect width="1200" height="800" fill="url(#bg)"/><rect width="1200" height="800" fill="url(#g1)"/><rect width="1200" height="800" fill="url(#g2)"/><circle cx="940" cy="180" r="140" fill="#a78bfa" fill-opacity="0.22"/><path d="M0 640 Q320 500 600 600 T1200 520 L1200 800 L0 800 Z" fill="#ffffff" fill-opacity="0.08"/></svg>`),
  },
  {
    id: 'art-product-stage',
    label: 'Studio Podium',
    tags: 'product pedestal minimal studio',
    width: 1000,
    height: 1000,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ede9fe"/><stop offset="100%" stop-color="#c4b5fd"/></linearGradient><linearGradient id="p" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#1f1338"/><stop offset="50%" stop-color="#4c1d95"/><stop offset="100%" stop-color="#1f1338"/></linearGradient></defs><rect width="1000" height="1000" fill="url(#w)"/><circle cx="500" cy="360" r="240" fill="#ffffff" fill-opacity="0.5"/><rect x="200" y="650" width="600" height="350" rx="20" fill="url(#p)"/><ellipse cx="500" cy="650" rx="300" ry="62" fill="#7c3aed"/><ellipse cx="500" cy="650" rx="230" ry="42" fill="#ffffff" fill-opacity="0.16"/><circle cx="770" cy="240" r="78" fill="#ed6126" fill-opacity="0.88"/></svg>`),
  },
  {
    id: 'art-mountain-dawn',
    label: 'Horizon Peaks',
    tags: 'landscape nature dusk sunset',
    width: 1200,
    height: 800,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#1e1b4b"/><stop offset="45%" stop-color="#6d28d9"/><stop offset="78%" stop-color="#ed6126"/><stop offset="100%" stop-color="#fde68a"/></linearGradient></defs><rect width="1200" height="800" fill="url(#sky)"/><circle cx="600" cy="460" r="110" fill="#fef3c7" fill-opacity="0.9"/><path d="M0 580 L230 390 L440 530 L690 320 L920 500 L1200 360 L1200 800 L0 800 Z" fill="#312e81" fill-opacity="0.72"/><path d="M0 640 L310 470 L570 610 L840 430 L1080 570 L1200 500 L1200 800 L0 800 Z" fill="#1f1338"/><path d="M0 710 Q300 660 600 720 T1200 690 L1200 800 L0 800 Z" fill="#0f0920"/></svg>`),
  },
  {
    id: 'art-geo-poster',
    label: 'Geometric Blocks',
    tags: 'bauhaus modern shapes editorial',
    width: 1000,
    height: 1000,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#f8f6ff"/><rect x="0" y="0" width="500" height="500" fill="#1f1338"/><circle cx="250" cy="250" r="160" fill="#ed6126"/><rect x="500" y="0" width="500" height="500" fill="#7c3aed"/><path d="M500 500 A500 500 0 0 1 1000 0 L1000 500 Z" fill="#38bdf8"/><rect x="0" y="500" width="500" height="500" fill="#ddd6fe"/><polygon points="0,1000 500,500 500,1000" fill="#4f46e5"/><circle cx="750" cy="750" r="220" fill="#1f1338"/><circle cx="750" cy="750" r="95" fill="#f8f6ff"/></svg>`),
  },
  {
    id: 'art-neon-grid',
    label: 'Cyber Horizon',
    tags: 'grid futuristic synthwave neon',
    width: 1200,
    height: 800,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#090614"/><stop offset="60%" stop-color="#2e1065"/><stop offset="100%" stop-color="#6d28d9"/></linearGradient></defs><rect width="1200" height="800" fill="url(#s)"/><circle cx="600" cy="400" r="145" fill="#ed6126"/><g fill="#090614"><rect x="440" y="385" width="320" height="8"/><rect x="440" y="410" width="320" height="10"/><rect x="440" y="438" width="320" height="14"/></g><rect y="460" width="1200" height="340" fill="#0d0820"/><g stroke="#38bdf8" stroke-opacity="0.6" stroke-width="2"><line x1="0" y1="490" x2="1200" y2="490"/><line x1="0" y1="530" x2="1200" y2="530"/><line x1="0" y1="585" x2="1200" y2="585"/><line x1="0" y1="660" x2="1200" y2="660"/><line x1="0" y1="750" x2="1200" y2="750"/><line x1="600" y1="460" x2="0" y2="800"/><line x1="600" y1="460" x2="260" y2="800"/><line x1="600" y1="460" x2="480" y2="800"/><line x1="600" y1="460" x2="720" y2="800"/><line x1="600" y1="460" x2="940" y2="800"/><line x1="600" y1="460" x2="1200" y2="800"/></g></svg>`),
  },
  {
    id: 'art-editorial-waves',
    label: 'Paper Waves',
    tags: 'clean organic layers white blue',
    width: 1200,
    height: 800,
    dataUrl: svgToDataUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 800"><rect width="1200" height="800" fill="#f5f3ff"/><path d="M0 160 C320 40 540 280 900 130 C1040 70 1130 90 1200 120 L1200 800 L0 800 Z" fill="#ddd6fe"/><path d="M0 320 C260 220 560 440 880 280 C1030 205 1130 240 1200 265 L1200 800 L0 800 Z" fill="#c4b5fd"/><path d="M0 490 C300 370 590 610 920 460 C1060 395 1140 420 1200 445 L1200 800 L0 800 Z" fill="#6d28d9"/><path d="M0 640 C280 560 610 730 960 600 C1090 550 1155 570 1200 590 L1200 800 L0 800 Z" fill="#1f1338"/></svg>`),
  },
];
