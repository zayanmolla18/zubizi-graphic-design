import type { BrandKit, DesignProject, MediaAsset } from '../../types/design';
import type { ChatMessage, ImageGenerationRecord, VideoGenerationJob } from '../../types/ai';
import type { FlowProject } from '../../types/flow';
import { DESIGN_TEMPLATES } from '../templates';
import { createId, createProject } from '../editor/defaults';

const KEYS = {
  projects: 'zb_projects_v1',
  favorites: 'zb_tpl_favorites_v1',
  recentTpls: 'zb_tpl_recent_v1',
  brandKit: 'zb_brand_kit_v1',
  settings: 'zb_settings_v1',
  aiChat: 'zb_ai_chat_v1',
  imageHistory: 'zb_image_history_v1',
  videoJobs: 'zb_video_jobs_v1',
  flowProject: 'zb_flow_project_v1',
  demoUsers: 'zb_demo_users_v1',
  demoSession: 'zb_demo_session_v1',
};

const DB_NAME = 'zubizi_studio_db';
const DB_VERSION = 1;
const STORE_ASSETS = 'assets';
const STORE_PROJECTS = 'projects';

export interface StudioSettings {
  displayName: string;
  email: string;
  theme: 'system' | 'light' | 'dark';
  defaultWidth: number;
  defaultHeight: number;
  snapEnabled: boolean;
  showGuides: boolean;
  autoSave: boolean;
}

export const DEFAULT_SETTINGS: StudioSettings = {
  displayName: 'Creative Studio User',
  email: 'demo@zubizi.local',
  theme: 'system',
  defaultWidth: 1080,
  defaultHeight: 1080,
  snapEnabled: true,
  showGuides: true,
  autoSave: true,
};

export const DEFAULT_BRAND_KIT: BrandKit = {
  id: 'brand_zubizi',
  name: 'Zubizi Graphic Design',
  tagline: 'Your Creativity. Without Limits.',
  voice: 'Modern, bold, clear, encouraging, and craft-focused. Zero hype, zero clutter.',
  colors: [
    { id: 'c1', name: 'Primary Orange', hex: '#ED6126' },
    { id: 'c2', name: 'Secondary Purple', hex: '#201439' },
    { id: 'c3', name: 'Studio Charcoal', hex: '#222222' },
    { id: 'c4', name: 'Soft Light Gray', hex: '#F0F0F0' },
    { id: 'c5', name: 'Pure White', hex: '#FFFFFF' },
    { id: 'c6', name: 'Deep Accent', hex: '#322157' },
  ],
  fonts: [
    { role: 'Heading', family: 'Raleway', weight: 800 },
    { role: 'Subheading', family: 'Raleway', weight: 600 },
    { role: 'Body', family: 'Raleway', weight: 400 },
    { role: 'Accent', family: 'JetBrains Mono', weight: 500 },
  ],
  logos: [
    { id: 'logo-circle', name: 'Official Zubizi White-Circle Logo', src: '/logo/zubizi-logo-circle.png', surface: 'any' },
  ],
  updatedAt: new Date().toISOString(),
};

function safeRead<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, val: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(val));
    return true;
  } catch {
    return false;
  }
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_ASSETS)) {
          db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
          db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

const STARTER_IDS = new Set(['prj_starter_ig', 'prj_starter_deck', 'prj_starter_ad']);
const STARTER_CLEANUP_KEY = 'zb_removed_starters_v1';

// Workspaces now start clean with zero pre-seeded starter projects.
// Runs a one-time cleanup for browsers that still hold the original starter IDs.
function ensureSeededProjects(): DesignProject[] {
  const existing = safeRead<DesignProject[] | null>(KEYS.projects, null);
  if (!existing || !Array.isArray(existing)) {
    safeWrite(KEYS.projects, []);
    safeWrite(STARTER_CLEANUP_KEY, true);
    return [];
  }
  if (!safeRead<boolean>(STARTER_CLEANUP_KEY, false)) {
    const cleaned = existing.filter((p) => !STARTER_IDS.has(p.id));
    safeWrite(KEYS.projects, cleaned);
    safeWrite(STARTER_CLEANUP_KEY, true);
    return cleaned;
  }
  return existing;
}

export function renameProject(id: string, newTitle: string): DesignProject | null {
  const p = getProject(id);
  if (!p) return null;
  const trimmed = newTitle.trim();
  if (!trimmed) return null;
  p.title = trimmed;
  saveProject(p);
  return p;
}

export function toggleFavoriteProject(id: string): boolean {
  const p = getProject(id);
  if (!p) return false;
  p.favorite = !p.favorite;
  saveProject(p);
  return p.favorite;
}

export function listProjects(includeTrashed = false): DesignProject[] {
  const all = ensureSeededProjects();
  return all
    .filter((p) => (includeTrashed ? true : !p.trashed))
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export function getProject(id: string): DesignProject | null {
  const all = ensureSeededProjects();
  return all.find((p) => p.id === id) || null;
}

export function saveProject(project: DesignProject): boolean {
  const all = ensureSeededProjects();
  const next: DesignProject = { ...project, updatedAt: new Date().toISOString() };
  const idx = all.findIndex((p) => p.id === next.id);
  if (idx >= 0) all[idx] = next;
  else all.unshift(next);
  const ok = safeWrite(KEYS.projects, all);
  // Mirror to IndexedDB opportunistically for larger docs
  void openDb().then((db) => {
    if (!db) return;
    try {
      const tx = db.transaction(STORE_PROJECTS, 'readwrite');
      tx.objectStore(STORE_PROJECTS).put(next);
    } catch {
      // ignore mirror error
    }
  });
  return ok;
}

export function duplicateProject(id: string): DesignProject | null {
  const src = getProject(id);
  if (!src) return null;
  const now = new Date().toISOString();
  const copy: DesignProject = {
    ...structuredClone(src),
    id: createId('prj'),
    title: `${src.title} (Copy)`,
    trashed: false,
    createdAt: now,
    updatedAt: now,
  };
  saveProject(copy);
  return copy;
}

export function setProjectTrashed(id: string, trashed: boolean): void {
  const p = getProject(id);
  if (!p) return;
  p.trashed = trashed;
  p.trashedAt = trashed ? new Date().toISOString() : undefined;
  saveProject(p);
}

export function deleteProjectPermanently(id: string): void {
  const all = ensureSeededProjects().filter((p) => p.id !== id);
  safeWrite(KEYS.projects, all);
}

export function emptyTrash(): void {
  const all = ensureSeededProjects().filter((p) => !p.trashed);
  safeWrite(KEYS.projects, all);
}

export function createProjectFromTemplate(templateId: string): DesignProject | null {
  const tpl = DESIGN_TEMPLATES.find((t) => t.id === templateId);
  if (!tpl) return null;
  const prj = createProject({
    title: tpl.title,
    kind: tpl.kind,
    category: tpl.category,
    width: tpl.width,
    height: tpl.height,
    pages: tpl.pages,
    templateId: tpl.id,
  });
  saveProject(prj);
  recordRecentTemplate(templateId);
  return prj;
}

export function getFavoriteTemplates(): string[] {
  return safeRead<string[]>(KEYS.favorites, []);
}

export function toggleFavoriteTemplate(id: string): string[] {
  const favs = new Set(getFavoriteTemplates());
  if (favs.has(id)) favs.delete(id);
  else favs.add(id);
  const arr = [...favs];
  safeWrite(KEYS.favorites, arr);
  return arr;
}

export function getRecentTemplates(): string[] {
  return safeRead<string[]>(KEYS.recentTpls, []);
}

export function recordRecentTemplate(id: string): void {
  const next = [id, ...getRecentTemplates().filter((x) => x !== id)].slice(0, 8);
  safeWrite(KEYS.recentTpls, next);
}

export function getBrandKit(): BrandKit {
  return safeRead<BrandKit>(KEYS.brandKit, DEFAULT_BRAND_KIT);
}

export function saveBrandKit(kit: BrandKit): void {
  safeWrite(KEYS.brandKit, { ...kit, updatedAt: new Date().toISOString() });
}

export function getSettings(): StudioSettings {
  return { ...DEFAULT_SETTINGS, ...safeRead<Partial<StudioSettings>>(KEYS.settings, {}) };
}

export function saveSettings(s: Partial<StudioSettings>): StudioSettings {
  const next = { ...getSettings(), ...s };
  safeWrite(KEYS.settings, next);
  if (s.theme) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (s.theme === 'system') {
      localStorage.removeItem('color-scheme');
      if (meta) meta.setAttribute('content', 'light dark');
    } else {
      localStorage.setItem('color-scheme', s.theme);
      if (meta) meta.setAttribute('content', s.theme);
    }
  }
  return next;
}

// SVG sanitizer to strip scripts, foreignObject, and event handlers from uploaded SVGs
export function sanitizeSvgText(raw: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'image/svg+xml');
  const forbidden = doc.querySelectorAll('script, foreignObject, iframe, object, embed');
  forbidden.forEach((n) => n.remove());
  doc.querySelectorAll('*').forEach((el) => {
    for (const attr of [...el.attributes]) {
      if (/^on/i.test(attr.name) || (/(href|src)$/i.test(attr.name) && /^\s*javascript:/i.test(attr.value))) {
        el.removeAttribute(attr.name);
      }
    }
  });
  return new XMLSerializer().serializeToString(doc.documentElement);
}

// Media Assets (IndexedDB)
export async function listAssets(): Promise<MediaAsset[]> {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    const tx = db.transaction(STORE_ASSETS, 'readonly');
    const req = tx.objectStore(STORE_ASSETS).getAll();
    req.onsuccess = () => {
      const items = (req.result || []) as MediaAsset[];
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      resolve(items);
    };
    req.onerror = () => resolve([]);
  });
}

export async function saveAsset(asset: MediaAsset): Promise<boolean> {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_ASSETS, 'readwrite');
      tx.objectStore(STORE_ASSETS).put(asset);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function deleteAsset(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    tx.objectStore(STORE_ASSETS).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function renameAsset(id: string, name: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE_ASSETS, 'readwrite');
    const store = tx.objectStore(STORE_ASSETS);
    const get = store.get(id);
    get.onsuccess = () => {
      if (get.result) {
        store.put({ ...get.result, name });
      }
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

export async function registerUploadedFont(asset: MediaAsset): Promise<string | null> {
  if (asset.kind !== 'font' || !asset.dataUrl) return null;
  const family = asset.fontFamilyName || asset.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
  try {
    const face = new FontFace(family, `url(${asset.dataUrl})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    return family;
  } catch {
    return null;
  }
}

export async function loadAllStoredFonts(): Promise<string[]> {
  const assets = await listAssets();
  const families: string[] = [];
  for (const a of assets) {
    if (a.kind === 'font') {
      const f = await registerUploadedFont(a);
      if (f) families.push(f);
    }
  }
  return families;
}

// AI / Flow Persistence
export const getAiChat = (): ChatMessage[] => safeRead<ChatMessage[]>(KEYS.aiChat, []);
export const saveAiChat = (msgs: ChatMessage[]): void => { safeWrite(KEYS.aiChat, msgs.slice(-60)); };

export const getImageHistory = (): ImageGenerationRecord[] => safeRead<ImageGenerationRecord[]>(KEYS.imageHistory, []);
export const saveImageHistory = (items: ImageGenerationRecord[]): void => { safeWrite(KEYS.imageHistory, items.slice(0, 40)); };

export const getVideoJobs = (): VideoGenerationJob[] => safeRead<VideoGenerationJob[]>(KEYS.videoJobs, []);
export const saveVideoJobs = (items: VideoGenerationJob[]): void => { safeWrite(KEYS.videoJobs, items.slice(0, 40)); };

export const DEFAULT_FLOW_PROJECT: FlowProject = {
  id: 'flow_starter',
  title: 'Autumn Campaign Film',
  logline: 'A moody 3-shot cinematic teaser showcasing modern minimalist studio craftsmanship.',
  defaultAspectRatio: '16:9',
  defaultStyle: 'Cinematic',
  references: [],
  scenes: [
    {
      id: 'sc_1',
      title: 'Opening Reveal',
      prompt: 'Ultra-wide slow dolly-in across a dark minimalist architectural gallery illuminated by warm amber horizon light and soft violet bounce shadows, subtle floating dust motes, 35mm anamorphic cinema lens.',
      description: 'Establish atmosphere and lighting mood before the product hero appears.',
      mode: 'text-to-video',
      aspectRatio: '16:9',
      durationSec: 5,
      cameraMovement: 'Dolly In',
      style: 'Cinematic',
      status: 'draft',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'sc_2',
      title: 'Hero Silhouette',
      prompt: 'Macro close-up tracking shot moving smoothly around a matte obsidian ceramic pedestal with crisp rim lighting, shallow depth of field, calm water reflections.',
      description: 'Highlight tactile texture and silhouette geometry.',
      mode: 'text-to-video',
      aspectRatio: '16:9',
      durationSec: 5,
      cameraMovement: 'Orbit',
      style: 'Luxury Commercial',
      status: 'draft',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'sc_3',
      title: 'Title Card Endframe',
      prompt: 'Elevated crane pull-back revealing balanced negative space on deep midnight indigo backdrop with soft radial key light ideal for animated typography overlay.',
      description: 'Clean hold frame for brand logo and launch date.',
      mode: 'text-to-image',
      aspectRatio: '16:9',
      durationSec: 4,
      cameraMovement: 'Crane Up',
      style: 'Editorial',
      status: 'draft',
      updatedAt: new Date().toISOString(),
    },
  ],
  updatedAt: new Date().toISOString(),
};

export const getFlowProject = (): FlowProject => safeRead<FlowProject>(KEYS.flowProject, DEFAULT_FLOW_PROJECT);
export const saveFlowProject = (p: FlowProject): void => {
  safeWrite(KEYS.flowProject, { ...p, updatedAt: new Date().toISOString() });
};

// Local Demo Mode Auth (salted SHA-256 via Web Crypto — NEVER plaintext passwords!)
interface StoredDemoUser {
  id: string;
  name: string;
  email: string;
  saltHex: string;
  hashHex: string;
  createdAt: string;
}

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder().encode(`${saltHex}:${password}`);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function demoSignUp(name: string, email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const normalized = email.trim().toLowerCase();
  const users = safeRead<StoredDemoUser[]>(KEYS.demoUsers, []);
  if (users.some((u) => u.email === normalized)) {
    return { ok: false, error: 'An account with this email already exists in local demo storage.' };
  }
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = [...saltBytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const hashHex = await hashPassword(password, saltHex);
  const user: StoredDemoUser = {
    id: createId('usr'),
    name: name.trim(),
    email: normalized,
    saltHex,
    hashHex,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  safeWrite(KEYS.demoUsers, users);
  safeWrite(KEYS.demoSession, { id: user.id, name: user.name, email: user.email, mode: 'local-demo' });
  saveSettings({ displayName: user.name, email: user.email });
  return { ok: true };
}

export async function demoSignIn(email: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const normalized = email.trim().toLowerCase();
  const users = safeRead<StoredDemoUser[]>(KEYS.demoUsers, []);
  const found = users.find((u) => u.email === normalized);
  if (!found) {
    return { ok: false, error: 'No local demo account found for that email. Create one on Sign Up first.' };
  }
  const hashHex = await hashPassword(password, found.saltHex);
  if (hashHex !== found.hashHex) {
    return { ok: false, error: 'Incorrect password.' };
  }
  safeWrite(KEYS.demoSession, { id: found.id, name: found.name, email: found.email, mode: 'local-demo' });
  saveSettings({ displayName: found.name, email: found.email });
  return { ok: true };
}

export function getDemoSession(): { id: string; name: string; email: string; mode: string } | null {
  return safeRead(KEYS.demoSession, null);
}

export function demoSignOut(): void {
  localStorage.removeItem(KEYS.demoSession);
}

export function exportAllStudioData(): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: 'Zubizi Graphic Design',
      projects: ensureSeededProjects(),
      brandKit: getBrandKit(),
      settings: getSettings(),
      favorites: getFavoriteTemplates(),
      flowProject: getFlowProject(),
    },
    null,
    2
  );
}

export function clearAllLocalData(): void {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
  void openDb().then((db) => {
    if (!db) return;
    try {
      db.transaction([STORE_ASSETS, STORE_PROJECTS], 'readwrite').objectStore(STORE_ASSETS).clear();
      db.transaction([STORE_ASSETS, STORE_PROJECTS], 'readwrite').objectStore(STORE_PROJECTS).clear();
    } catch {
      // ignore
    }
  });
}
