export type ElementType = 'text' | 'shape' | 'image' | 'icon' | 'line' | 'arrow' | 'path';

export type ShapeKind =
  | 'rect'
  | 'rounded-rect'
  | 'pill'
  | 'circle'
  | 'ellipse'
  | 'triangle'
  | 'diamond'
  | 'pentagon'
  | 'hexagon'
  | 'star'
  | 'heart'
  | 'speech-bubble';

export type GradientType = 'linear' | 'radial';

export interface GradientStop {
  offset: number; // 0 to 100
  color: string;
}

export interface GradientFill {
  type: GradientType;
  angle: number; // degrees for linear
  stops: GradientStop[];
}

export interface StrokeStyle {
  color: string;
  width: number;
  dash: 'solid' | 'dashed' | 'dotted';
}

export interface ShadowStyle {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
}

export interface ImageCrop {
  top: number;    // 0–0.45 fraction inset
  right: number;
  bottom: number;
  left: number;
  scale: number;  // 1–3
  panX: number;   // -0.5 to 0.5
  panY: number;   // -0.5 to 0.5
}

export interface BaseElement {
  id: string;
  type: ElementType;
  name: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // degrees
  opacity: number;  // 0 to 1
  locked: boolean;
  hidden: boolean;
  groupId?: string;
  flipX?: boolean;
  flipY?: boolean;
  shadow: ShadowStyle;
  stroke: StrokeStyle;
  cornerRadius: number;
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  fontStyle: 'normal' | 'italic';
  textDecoration: 'none' | 'underline' | 'line-through';
  textAlign: 'left' | 'center' | 'right' | 'justify';
  lineHeight: number;
  letterSpacing: number; // px
  color: string;
  backgroundColor?: string;
  gradient?: GradientFill | null;
  padding?: number;
}

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shape: ShapeKind;
  fill: string;
  gradient: GradientFill | null;
}

export interface LineElement extends BaseElement {
  type: 'line' | 'arrow';
  color: string;
  strokeWidth: number;
  dash: 'solid' | 'dashed' | 'dotted';
  arrowEnd: boolean;
  arrowStart: boolean;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  src: string;
  naturalWidth: number;
  naturalHeight: number;
  fit: 'cover' | 'contain' | 'fill';
  crop: ImageCrop;
  filterBrightness: number; // 0.5–1.5
  filterContrast: number;   // 0.5–1.5
  filterSaturate: number;   // 0–2
  filterBlur: number;       // 0–20 px
  filterGrayscale: number;  // 0–1
}

export interface IconElement extends BaseElement {
  type: 'icon';
  iconId: string;
  fill: string;
  strokeColor: string;
  strokeWidth: number;
}

export interface PathElement extends BaseElement {
  type: 'path';
  d: string;          // SVG path data normalized to element box
  viewBoxW: number;
  viewBoxH: number;
  strokeColor: string;
  strokeWidth: number;
  fill: string;
  lineCap: 'round' | 'square' | 'butt';
  highlighter?: boolean;
}

export type DesignElement =
  | TextElement
  | ShapeElement
  | LineElement
  | ImageElement
  | IconElement
  | PathElement;

export interface PageBackground {
  mode: 'solid' | 'gradient' | 'image';
  color: string;
  gradient: GradientFill | null;
  imageSrc?: string;
  imageOpacity?: number;
  pattern?: 'none' | 'dots' | 'grid' | 'diagonal';
}

export interface DesignPage {
  id: string;
  name: string;
  background: PageBackground;
  elements: DesignElement[];
  notes?: string;
  transition?: 'none' | 'fade' | 'slide';
}

export type ProjectKind = 'design' | 'presentation' | 'document';

export interface DocumentBlock {
  id: string;
  kind: 'h1' | 'h2' | 'h3' | 'paragraph' | 'bullet' | 'numbered' | 'quote' | 'callout' | 'image' | 'divider';
  text: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  imageSrc?: string;
  caption?: string;
  pageBreakBefore?: boolean;
}

export interface DesignProject {
  id: string;
  title: string;
  kind: ProjectKind;
  category: string;
  width: number;
  height: number;
  unit: 'px';
  pages: DesignPage[];
  docBlocks?: DocumentBlock[];
  docTheme?: {
    fontFamily: string;
    accentColor: string;
    paperColor: string;
    textColor: string;
  };
  templateId?: string;
  tags: string[];
  favorite: boolean;
  trashed: boolean;
  trashedAt?: string;
  createdAt: string;
  updatedAt: string;
  thumbnailBg?: string;
}

export interface DesignTemplate {
  id: string;
  title: string;
  description: string;
  category: string;
  kind: ProjectKind;
  width: number;
  height: number;
  tags: string[];
  formatLabel: string;
  pages: DesignPage[];
}

export interface FormatPreset {
  id: string;
  label: string;
  category: string;
  width: number;
  height: number;
  kind: ProjectKind;
  icon: string;
  description: string;
}

export interface BrandColor {
  id: string;
  name: string;
  hex: string;
}

export interface BrandFont {
  role: 'Heading' | 'Subheading' | 'Body' | 'Accent';
  family: string;
  weight: number;
}

export interface BrandKit {
  id: string;
  name: string;
  tagline: string;
  voice: string;
  colors: BrandColor[];
  fonts: BrandFont[];
  logos: { id: string; name: string; src: string; surface: 'light' | 'dark' | 'any' }[];
  updatedAt: string;
}

export type AssetKind = 'image' | 'svg' | 'font' | 'video';

export interface MediaAsset {
  id: string;
  name: string;
  kind: AssetKind;
  mimeType: string;
  sizeBytes: number;
  width?: number;
  height?: number;
  dataUrl?: string; // stored in IndexedDB for binary persistence; falls back to runtime URL for videos
  fontFamilyName?: string;
  createdAt: string;
  source: 'upload' | 'brand' | 'ai';
}
