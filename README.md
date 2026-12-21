# Zubizi Graphic Design

An AI-powered graphic design, presentation, document, and cinematic storytelling platform built strictly with **Astro, TypeScript, HTML, CSS, and vanilla JavaScript** (no React, Vue, Svelte, Angular, Next.js, Tailwind, Bootstrap, or jQuery).

## Brand Identity

- Official uploaded Zubizi logo preserved untouched at `public/logo/zubizi-logo.png`.
- Proportion-preserving transparent light and dark mark treatments extracted from the uploaded logo: `public/logo/zubizi-mark-light.png` and `public/logo/zubizi-mark-dark.png`.
- AI Assistant: **Zubizi AI** (`/ai`).
- Cinematic Storytelling Studio: **Zubizi Flow** (`/flow`).

## Quick Start

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:4321`.

For a production build and server run:

```bash
npm run build
npm start
```

## Optional AI Provider Configuration

All AI integrations are isolated server-side inside `src/lib/providers/*` and exposed through Astro API endpoints (`src/pages/api/*`). API keys are **never** prefixed with `PUBLIC_` and never sent to browser JavaScript.

Copy `.env.example` to `.env` and fill in any provider(s) you want to enable:

- **Free / Local Text Models**: `OLLAMA_BASE_URL` (e.g. `http://127.0.0.1:11434`), `OLLAMA_MODEL`
- **Cloud Text Models**: `GEMINI_API_KEY`, `OPENAI_API_KEY`, or `ANTHROPIC_API_KEY`
- **Free / Local Image Generation**: `LOCAL_SD_URL` (Automatic1111 / SD-WebUI compatible endpoint)
- **Cloud Image Models**: `HUGGINGFACE_API_KEY`, `OPENAI_API_KEY`, `STABILITY_API_KEY`, or `REPLICATE_API_TOKEN`
- **Cloud Video Models**: `RUNWAY_API_KEY`, `LUMA_API_KEY`, or `REPLICATE_API_TOKEN`

Without any provider configured, Zubizi honestly reports provider status in the UI and `/settings#providers`—it never fabricates fake AI responses—while the entire graphic design editor, templates, Brand Kit, presentations, documents, asset library, and Flow storyboard planner remain 100% functional locally.

## Routes

| Route | Purpose |
| :--- | :--- |
| `/` | Marketing landing page with live template previews |
| `/home` | Main Canva-inspired dashboard (18 quick-start formats, search, recents) |
| `/templates` | Filterable original template library with favorites & previews |
| `/projects` | My Projects manager with search, sort, duplicate, trash & JSON import/export |
| `/trash` | Restore or permanently delete trashed projects |
| `/brand` | Brand Kit (official logos, custom logo uploads, colors, typography) |
| `/editor` & `/editor/[id]` | Full browser graphic design editor (SVG live stage + HTML Canvas exporter) |
| `/ai` | Zubizi AI creative assistant hub |
| `/ai/image` | AI Image Studio |
| `/ai/video` | AI Video Studio |
| `/ai/design` | AI Design Generator (plus clearly labeled non-AI local blueprint starter) |
| `/ai/presentation` | AI Presentation Generator (plus clearly labeled non-AI local outline starter) |
| `/ai/writer` | AI Writing Assistant |
| `/flow` | Zubizi Flow dark cinematic storyboard & scene timeline |
| `/presentations` | Presentation editor with fullscreen Present Mode & multi-page PDF export |
| `/documents` | Rich block document editor with Markdown & print/PDF export |
| `/uploads` | Asset library (IndexedDB storage, SVG sanitization, custom FontFace loader) |
| `/settings` | Theme preference, defaults, live provider diagnostics & JSON backup |
| `/pricing` | Free-first model & transparent AI compute disclosure |
| `/login` & `/signup` | Clearly labeled local demo auth using salted SHA-256 hashing |

## Exports

- **PNG & JPEG** — Rasterized at 1×, 2×, or 3× via offscreen HTML5 Canvas 2D (`src/lib/export/canvasExporter.ts`).
- **SVG** — Clean scalable vector export from the structured document model.
- **PDF** — Zero-dependency multi-page PDF 1.4 writer generating real downloadable PDF documents in-browser.
- **JSON** — Editable `.zubizi.json` project backup & storyboard export.
- **Markdown** — Clean Markdown export from `/documents`.

## Security Notes

- Uploaded SVGs are sanitized via DOMParser to remove `<script>`, `<foreignObject>`, embedded objects, inline event handlers, and `javascript:` URLs.
- Local demo authentication hashes passwords with Web Crypto salted SHA-256 (`crypto.subtle.digest`) and never stores plaintext passwords.
- Server API endpoints read secrets solely from server-side `process.env`.
