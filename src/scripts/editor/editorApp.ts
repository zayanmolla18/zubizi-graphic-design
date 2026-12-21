import type {
  DesignElement,
  DesignPage,
  DesignProject,
  GradientFill,
  ImageElement,
  LineElement,
  ShapeElement,
  ShapeKind,
  TextElement,
} from '../../types/design';
import {
  COLOR_SWATCHES,
  EDITOR_ICONS,
  FONT_OPTIONS,
  GRADIENT_PRESETS,
  STOCK_ARTWORKS,
} from '../../lib/editor/catalog';
import {
  createEmptyPage,
  createIconElement,
  createId,
  createImageElement,
  createLineElement,
  createPathElement,
  createProject,
  createShapeElement,
  createTextElement,
  gradientToCss,
  renderPageToSvgString,
  shapeSvgGeometry,
} from '../../lib/editor/defaults';
import { DESIGN_TEMPLATES } from '../../lib/templates';
import {
  createProjectFromTemplate,
  getBrandKit,
  getProject,
  listAssets,
  listProjects,
  loadAllStoredFonts,
  registerUploadedFont,
  sanitizeSvgText,
  saveAsset,
  saveProject,
} from '../../lib/storage/localStore';
import {
  exportPageJpeg,
  exportPagePng,
  exportPageSvg,
  exportProjectJson,
  exportProjectPdf,
} from '../../lib/export/canvasExporter';
import { fetchProviderStatus, initDialogFallbacks, showToast } from '../shared/ui';

type ToolTab =
  | 'design'
  | 'elements'
  | 'text'
  | 'uploads'
  | 'shapes'
  | 'photos'
  | 'background'
  | 'templates'
  | 'draw'
  | 'ai'
  | 'projects';

interface GuideLine {
  axis: 'x' | 'y';
  pos: number;
}

const SHAPE_KINDS: { kind: ShapeKind; label: string }[] = [
  { kind: 'rect', label: 'Rectangle' },
  { kind: 'rounded-rect', label: 'Rounded' },
  { kind: 'pill', label: 'Pill' },
  { kind: 'circle', label: 'Circle' },
  { kind: 'ellipse', label: 'Ellipse' },
  { kind: 'triangle', label: 'Triangle' },
  { kind: 'diamond', label: 'Diamond' },
  { kind: 'pentagon', label: 'Pentagon' },
  { kind: 'hexagon', label: 'Hexagon' },
  { kind: 'star', label: 'Star' },
  { kind: 'heart', label: 'Heart' },
  { kind: 'speech-bubble', label: 'Bubble' },
];

const esc = (s: string): string =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

export function bootGraphicEditor(): void {
  const root = document.getElementById('editor-app');
  if (!root) return;

  initDialogFallbacks();

  const initialProjectId = root.dataset.projectId || '';
  const initialTemplateId = root.dataset.templateId || '';

  // Load or bootstrap project
  let project: DesignProject;
  if (initialTemplateId) {
    const fromTpl = createProjectFromTemplate(initialTemplateId);
    project = fromTpl || createProject({ title: 'Untitled Design' });
    if (fromTpl) history.replaceState(null, '', `/editor/${fromTpl.id}`);
  } else if (initialProjectId) {
    const existing = getProject(initialProjectId);
    if (existing) {
      project = existing;
    } else {
      project = createProject({ title: 'Untitled Design' });
      project.id = initialProjectId;
      saveProject(project);
    }
  } else {
    const all = listProjects().filter((p) => p.kind !== 'document');
    if (all.length > 0 && !new URLSearchParams(window.location.search).has('new')) {
      project = all[0];
    } else {
      project = createProject({ title: 'Untitled Design' });
      saveProject(project);
    }
  }

  let activePageIdx = 0;
  let selectedIds: string[] = [];
  let activeTool: ToolTab = 'design';
  let inspectorTab: 'props' | 'layers' = 'props';
  let zoom = 0.6;
  let clipboard: DesignElement[] = [];
  let cropModeElId: string | null = null;
  let editingTextId: string | null = null;
  let customFonts: string[] = [];
  let guides: GuideLine[] = [];
  let spacePanning = false;
  let drawMode: 'pen' | 'highlighter' | 'eraser' = 'pen';
  let drawColor = '#7C3AED';
  let drawSize = 6;

  // Undo / Redo stacks
  let undoStack: string[] = [];
  let redoStack: string[] = [];
  let saveTimer: number | null = null;

  const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T | null;
  const titleInput = $<HTMLInputElement>('ed-doc-title')!;
  const saveDot = $('ed-save-dot')!;
  const saveLabel = $('ed-save-label')!;
  const undoBtn = $<HTMLButtonElement>('ed-undo-btn')!;
  const redoBtn = $<HTMLButtonElement>('ed-redo-btn')!;
  const drawerTitle = $('ed-drawer-title')!;
  const drawerBody = $('ed-drawer-body')!;
  const inspectorBody = $('ed-inspector-body')!;
  const viewport = $('ed-viewport')!;
  const frame = $('ed-artboard-frame')!;
  const artboardSvg = document.getElementById('ed-artboard-svg') as unknown as SVGSVGElement;
  const overlayLayer = $('ed-overlay-layer')!;
  const drawOverlay = document.getElementById('ed-draw-overlay') as unknown as SVGSVGElement;
  const pagesStrip = $('ed-pages-strip')!;
  const zoomRange = $<HTMLInputElement>('ed-zoom-range')!;
  const zoomFitBtn = $('ed-zoom-fit')!;
  const contextLeft = $('ed-context-left')!;
  const contextRight = $('ed-context-right')!;
  const fileInput = $<HTMLInputElement>('ed-file-input')!;

  const currentPage = (): DesignPage => {
    if (!project.pages[activePageIdx]) activePageIdx = Math.max(0, project.pages.length - 1);
    return project.pages[activePageIdx];
  };

  const selectedElements = (): DesignElement[] =>
    currentPage().elements.filter((el) => selectedIds.includes(el.id));

  const primarySelected = (): DesignElement | null =>
    selectedIds.length ? currentPage().elements.find((el) => el.id === selectedIds[0]) || null : null;

  const pushHistory = () => {
    const snap = JSON.stringify(project.pages);
    if (undoStack[undoStack.length - 1] === snap) return;
    undoStack.push(snap);
    if (undoStack.length > 60) undoStack.shift();
    redoStack = [];
    syncUndoButtons();
  };

  const syncUndoButtons = () => {
    undoBtn.disabled = undoStack.length === 0;
    redoBtn.disabled = redoStack.length === 0;
  };

  const flushSaveNow = () => {
    if (saveTimer) {
      window.clearTimeout(saveTimer);
      saveTimer = null;
    }
    const ok = saveProject(project);
    saveDot.dataset.state = ok ? 'saved' : 'error';
    saveLabel.textContent = ok ? 'Saved locally' : 'Storage full';
    window.dispatchEvent(new CustomEvent('zb:design-dirty', { detail: { dirty: false } }));
    return ok;
  };

  const scheduleSave = () => {
    saveDot.dataset.state = 'saving';
    saveLabel.textContent = 'Saving…';
    window.dispatchEvent(new CustomEvent('zb:design-dirty', { detail: { dirty: true } }));
    if (saveTimer) window.clearTimeout(saveTimer);
    saveTimer = window.setTimeout(() => {
      saveTimer = null;
      const ok = saveProject(project);
      saveDot.dataset.state = ok ? 'saved' : 'error';
      saveLabel.textContent = ok ? 'Saved locally' : 'Storage full';
      window.dispatchEvent(new CustomEvent('zb:design-dirty', { detail: { dirty: false } }));
    }, 220);
  };

  window.addEventListener('zb:flush-save', () => {
    if (saveTimer) flushSaveNow();
  });

  const undo = () => {
    if (!undoStack.length) return;
    redoStack.push(JSON.stringify(project.pages));
    project.pages = JSON.parse(undoStack.pop()!);
    selectedIds = [];
    cropModeElId = null;
    syncUndoButtons();
    scheduleSave();
    renderAll();
  };

  const redo = () => {
    if (!redoStack.length) return;
    undoStack.push(JSON.stringify(project.pages));
    project.pages = JSON.parse(redoStack.pop()!);
    selectedIds = [];
    cropModeElId = null;
    syncUndoButtons();
    scheduleSave();
    renderAll();
  };

  const setZoom = (val: number) => {
    zoom = Math.max(0.15, Math.min(3, val));
    zoomRange.value = String(Math.round(zoom * 100));
    zoomFitBtn.textContent = `${Math.round(zoom * 100)}%`;
    frame.style.width = `${project.width * zoom}px`;
    frame.style.height = `${project.height * zoom}px`;
    renderOverlays();
  };

  const fitZoom = () => {
    const r = viewport.getBoundingClientRect();
    const pad = window.innerWidth < 720 ? 32 : 96;
    const availW = Math.max(160, r.width - pad);
    const availH = Math.max(160, r.height - pad);
    const z = Math.min(availW / project.width, availH / project.height, 1.5);
    setZoom(Math.round(z * 100) / 100);
  };

  // RENDER CANVAS
  const renderCanvas = () => {
    const page = currentPage();
    artboardSvg.setAttribute('viewBox', `0 0 ${project.width} ${project.height}`);
    artboardSvg.setAttribute('width', String(project.width));
    artboardSvg.setAttribute('height', String(project.height));
    const svgStr = renderPageToSvgString(page, project.width, project.height, true);
    const innerMatch = svgStr.match(/<svg[^>]*>([\s\S]*)<\/svg>/);
    artboardSvg.innerHTML = innerMatch ? innerMatch[1] : '';
    drawOverlay.toggleAttribute('hidden', activeTool !== 'draw');
    if (activeTool === 'draw') {
      drawOverlay.setAttribute('viewBox', `0 0 ${project.width} ${project.height}`);
    }
    renderOverlays();
  };

  const renderOverlays = () => {
    overlayLayer.innerHTML = '';
    const page = currentPage();

    // Snapping guide lines
    for (const g of guides) {
      const div = document.createElement('div');
      div.className = 'ed-guide-line';
      if (g.axis === 'x') {
        div.style.left = `${g.pos * zoom}px`;
        div.style.top = '0';
        div.style.width = '1.5px';
        div.style.height = '100%';
      } else {
        div.style.top = `${g.pos * zoom}px`;
        div.style.left = '0';
        div.style.height = '1.5px';
        div.style.width = '100%';
      }
      overlayLayer.appendChild(div);
    }

    if (editingTextId) return;

    const selected = page.elements.filter((el) => selectedIds.includes(el.id) && !el.hidden);
    if (!selected.length) return;

    if (selected.length === 1) {
      const el = selected[0];
      const box = document.createElement('div');
      box.className = 'ed-selection-box';
      box.dataset.locked = String(el.locked);
      box.style.left = `${el.x * zoom}px`;
      box.style.top = `${el.y * zoom}px`;
      box.style.width = `${Math.max(2, el.width * zoom)}px`;
      box.style.height = `${Math.max(2, el.height * zoom)}px`;
      box.style.transform = el.rotation ? `rotate(${el.rotation}deg)` : '';
      box.style.transformOrigin = 'center center';
      if (cropModeElId === el.id && el.type === 'image') {
        box.style.borderColor = '#ed6126';
        box.style.borderStyle = 'dashed';
      }

      if (!el.locked) {
        const handles: [string, string, string][] = [
          ['nw', '0%', '0%'],
          ['n', '50%', '0%'],
          ['ne', '100%', '0%'],
          ['e', '100%', '50%'],
          ['se', '100%', '100%'],
          ['s', '50%', '100%'],
          ['sw', '0%', '100%'],
          ['w', '0%', '50%'],
        ];
        for (const [dir, lx, ly] of handles) {
          const h = document.createElement('div');
          h.className = 'ed-handle';
          h.dataset.handle = dir;
          h.style.left = lx;
          h.style.top = ly;
          h.addEventListener('pointerdown', (e) => startResize(e, el, dir));
          box.appendChild(h);
        }
        const rot = document.createElement('div');
        rot.className = 'ed-handle-rotate';
        rot.title = 'Rotate (hold Shift for 15° snap)';
        rot.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><polyline points="21 3 21 8 16 8"/></svg>';
        rot.addEventListener('pointerdown', (e) => startRotate(e, el));
        box.appendChild(rot);
      }
      overlayLayer.appendChild(box);
    } else {
      // Multi-select union bounding box
      const minX = Math.min(...selected.map((e) => e.x));
      const minY = Math.min(...selected.map((e) => e.y));
      const maxX = Math.max(...selected.map((e) => e.x + e.width));
      const maxY = Math.max(...selected.map((e) => e.y + e.height));
      const box = document.createElement('div');
      box.className = 'ed-selection-box';
      box.style.left = `${minX * zoom}px`;
      box.style.top = `${minY * zoom}px`;
      box.style.width = `${(maxX - minX) * zoom}px`;
      box.style.height = `${(maxY - minY) * zoom}px`;
      box.style.borderStyle = 'dashed';
      overlayLayer.appendChild(box);
      for (const el of selected) {
        const sub = document.createElement('div');
        sub.className = 'ed-selection-box';
        sub.style.borderWidth = '1px';
        sub.style.opacity = '0.7';
        sub.style.left = `${el.x * zoom}px`;
        sub.style.top = `${el.y * zoom}px`;
        sub.style.width = `${el.width * zoom}px`;
        sub.style.height = `${el.height * zoom}px`;
        sub.style.transform = el.rotation ? `rotate(${el.rotation}deg)` : '';
        overlayLayer.appendChild(sub);
      }
    }
  };

  // RENDER PAGES STRIP
  const renderPagesStrip = () => {
    pagesStrip.innerHTML = project.pages
      .map(
        (pg, idx) =>
          `<button type="button" class="ed-page-pill" data-page-idx="${idx}" aria-current="${idx === activePageIdx ? 'true' : 'false'}">${idx + 1}. ${esc(pg.name)}</button>`
      )
      .join('');
    pagesStrip.querySelectorAll<HTMLButtonElement>('[data-page-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activePageIdx = Number(btn.dataset.pageIdx) || 0;
        selectedIds = [];
        cropModeElId = null;
        renderAll();
      });
    });
  };

  // RENDER CONTEXT BAR (Canva-style floating toolbar for Text, Shapes, Images & Object actions)
  const renderContextBar = () => {
    const sel = selectedElements();
    if (!sel.length) {
      contextLeft.innerHTML = `<span class="muted" style="font-size:0.78rem;">${project.width} × ${project.height} px · Click an object to edit, drag blank space to multi-select, double-click text to type</span>`;
      contextRight.innerHTML = '';
      return;
    }

    const single = sel.length === 1 ? sel[0] : null;
    const isGrouped = sel.length > 1 && sel.every((e) => e.groupId && e.groupId === sel[0].groupId);
    const allLocked = sel.every((e) => e.locked);
    const allFonts = [
      ...FONT_OPTIONS,
      ...customFonts.map((f) => ({ label: `${f} (Uploaded)`, value: `'${f}', sans-serif`, category: 'Uploaded' })),
    ];

    if (single && single.type === 'text') {
      const te = single as TextElement;
      const isUpper = te.text === te.text.toUpperCase() && /[A-Z]/.test(te.text);
      contextLeft.innerHTML = `
        <div class="ed-ctx-group">
          <select id="ctx-font" class="ed-ctx-select" aria-label="Font family" title="Font family">
            ${allFonts.map((f) => `<option value="${esc(f.value)}" ${te.fontFamily === f.value ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}
          </select>
          <div class="ed-ctx-stepper" title="Font size (px)">
            <button type="button" id="ctx-fs-dec" aria-label="Decrease font size">−</button>
            <input type="number" id="ctx-fs-val" min="8" max="420" value="${Math.round(te.fontSize)}" aria-label="Font size" />
            <button type="button" id="ctx-fs-inc" aria-label="Increase font size">+</button>
          </div>
          <label class="ed-ctx-color" title="Text color" aria-label="Text color">
            <span style="font-weight:800;font-size:0.84rem;transform:translateY(-2px);">A</span>
            <span class="ed-ctx-color-bar" style="background:${esc(te.color)};"></span>
            <input type="color" id="ctx-tcol" value="${te.color.startsWith('#') ? te.color : '#1F1338'}" aria-label="Choose text color" />
          </label>
          <span class="ed-ctx-sep" aria-hidden="true"></span>
          <button type="button" class="ed-ctx-btn" id="ctx-bold" aria-pressed="${te.fontWeight >= 700}" title="Bold (Ctrl+B)"><strong>B</strong></button>
          <button type="button" class="ed-ctx-btn" id="ctx-italic" aria-pressed="${te.fontStyle === 'italic'}" title="Italic (Ctrl+I)"><em style="font-family:Georgia,serif;">I</em></button>
          <button type="button" class="ed-ctx-btn" id="ctx-under" aria-pressed="${te.textDecoration === 'underline'}" title="Underline (Ctrl+U)"><u>U</u></button>
          <button type="button" class="ed-ctx-btn" id="ctx-strike" aria-pressed="${te.textDecoration === 'line-through'}" title="Strikethrough"><s>S</s></button>
          <button type="button" class="ed-ctx-btn" id="ctx-upper" aria-pressed="${isUpper}" title="Toggle uppercase">aA</button>
          <span class="ed-ctx-sep" aria-hidden="true"></span>
          <button type="button" class="ed-ctx-btn" data-ctx-talign="left" aria-pressed="${te.textAlign === 'left'}" title="Align left">≡</button>
          <button type="button" class="ed-ctx-btn" data-ctx-talign="center" aria-pressed="${te.textAlign === 'center'}" title="Align center">═</button>
          <button type="button" class="ed-ctx-btn" data-ctx-talign="right" aria-pressed="${te.textAlign === 'right'}" title="Align right">≣</button>
        </div>
      `;

      // Bind live text toolbar controls
      $('ctx-font')?.addEventListener('change', (e) => { pushHistory(); te.fontFamily = (e.target as HTMLSelectElement).value; scheduleSave(); renderAll(); });
      const setFs = (next: number) => { pushHistory(); te.fontSize = Math.max(8, Math.min(420, Math.round(next))); scheduleSave(); renderAll(); };
      $('ctx-fs-dec')?.addEventListener('click', () => setFs(te.fontSize - (te.fontSize > 24 ? 4 : 2)));
      $('ctx-fs-inc')?.addEventListener('click', () => setFs(te.fontSize + (te.fontSize >= 24 ? 4 : 2)));
      $('ctx-fs-val')?.addEventListener('change', (e) => { const v = Number((e.target as HTMLInputElement).value); if (!Number.isNaN(v)) setFs(v); });
      $('ctx-tcol')?.addEventListener('input', (e) => {
        te.color = (e.target as HTMLInputElement).value;
        te.gradient = null;
        const bar = contextLeft.querySelector<HTMLElement>('.ed-ctx-color-bar');
        if (bar) bar.style.background = te.color;
        scheduleSave();
        renderCanvas();
        renderInspector();
      });
      $('ctx-bold')?.addEventListener('click', () => { pushHistory(); te.fontWeight = te.fontWeight >= 700 ? 400 : 800; scheduleSave(); renderAll(); });
      $('ctx-italic')?.addEventListener('click', () => { pushHistory(); te.fontStyle = te.fontStyle === 'italic' ? 'normal' : 'italic'; scheduleSave(); renderAll(); });
      $('ctx-under')?.addEventListener('click', () => { pushHistory(); te.textDecoration = te.textDecoration === 'underline' ? 'none' : 'underline'; scheduleSave(); renderAll(); });
      $('ctx-strike')?.addEventListener('click', () => { pushHistory(); te.textDecoration = te.textDecoration === 'line-through' ? 'none' : 'line-through'; scheduleSave(); renderAll(); });
      $('ctx-upper')?.addEventListener('click', () => {
        pushHistory();
        te.text = isUpper ? te.text.toLowerCase().replace(/(^\w|\.\s+\w)/g, (m) => m.toUpperCase()) : te.text.toUpperCase();
        scheduleSave();
        renderAll();
      });
      contextLeft.querySelectorAll<HTMLButtonElement>('[data-ctx-talign]').forEach((b) =>
        b.addEventListener('click', () => { pushHistory(); te.textAlign = b.dataset.ctxTalign as TextElement['textAlign']; scheduleSave(); renderAll(); })
      );
      $('ctx-more-props')?.addEventListener('click', () => {
        inspectorTab = 'props';
        root.dataset.inspectorCollapsed = 'false';
        if (window.innerWidth <= 1080) root.dataset.mobileInspector = 'open';
        root.querySelectorAll<HTMLButtonElement>('[data-insp-tab]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.inspTab === 'props')));
        renderInspector();
      });
    } else if (single && single.type === 'shape') {
      const se = single as ShapeElement;
      contextLeft.innerHTML = `
        <div class="ed-ctx-group">
          <label class="ed-ctx-color" title="Fill color" aria-label="Shape fill color">
            <span style="width:16px;height:16px;border-radius:4px;background:${esc(se.fill)};border:1px solid rgba(0,0,0,0.2);"></span>
            <input type="color" id="ctx-scol" value="${se.fill.startsWith('#') ? se.fill : '#7C3AED'}" aria-label="Choose fill color" />
          </label>
          <span style="font-weight:600;font-size:0.8rem;">${esc(se.name)}</span>
          <span class="muted mono" style="font-size:0.74rem;">${Math.round(se.width)}×${Math.round(se.height)}</span>
        </div>
      `;
      $('ctx-scol')?.addEventListener('input', (e) => { se.fill = (e.target as HTMLInputElement).value; se.gradient = null; scheduleSave(); renderCanvas(); });
    } else {
      const label = single ? `${esc(single.name)} (${Math.round(single.width)}×${Math.round(single.height)})` : `${sel.length} objects selected`;
      contextLeft.innerHTML = `<span style="font-weight:600;font-size:0.8rem;">${label}</span>`;
    }

    contextRight.innerHTML = `
      <div class="ed-ctx-group">
        ${single && single.type === 'image' ? `<button type="button" class="ed-ctx-btn ${cropModeElId === single.id ? 'is-active' : ''}" id="ctx-crop">Crop</button>` : ''}
        ${sel.length > 1 ? `<button type="button" class="ed-ctx-btn" id="ctx-group">${isGrouped ? 'Ungroup' : 'Group'}</button>` : ''}
        <button type="button" class="ed-ctx-btn" id="ctx-back" title="Send backward" aria-label="Send backward">↓</button>
        <button type="button" class="ed-ctx-btn" id="ctx-fwd" title="Bring forward" aria-label="Bring forward">↑</button>
        <button type="button" class="ed-ctx-btn" id="ctx-dup" title="Duplicate (Ctrl+D)" aria-label="Duplicate">⧉</button>
        <button type="button" class="ed-ctx-btn" id="ctx-lock" title="${allLocked ? 'Unlock' : 'Lock'}" aria-label="${allLocked ? 'Unlock' : 'Lock'}">${allLocked ? '🔒' : '🔓'}</button>
        <button type="button" class="ed-ctx-btn is-danger" id="ctx-del" title="Delete" aria-label="Delete">Delete</button>
      </div>
    `;
    $('ctx-crop')?.addEventListener('click', () => {
      if (!single) return;
      cropModeElId = cropModeElId === single.id ? null : single.id;
      inspectorTab = 'props';
      renderAll();
      if (cropModeElId) showToast('Adjust Crop sliders in Properties panel', 'info', 2200);
    });
    $('ctx-group')?.addEventListener('click', toggleGroupSelection);
    $('ctx-back')?.addEventListener('click', () => reorderSelection('back'));
    $('ctx-fwd')?.addEventListener('click', () => reorderSelection('forward'));
    $('ctx-dup')?.addEventListener('click', duplicateSelection);
    $('ctx-lock')?.addEventListener('click', () => {
      pushHistory();
      const target = !allLocked;
      sel.forEach((e) => (e.locked = target));
      scheduleSave();
      renderAll();
    });
    $('ctx-del')?.addEventListener('click', deleteSelection);
  };

  // RENDER LEFT DRAWER PANELS (all 11 tabs!)
  const renderDrawer = async () => {
    const names: Record<ToolTab, string> = {
      design: 'Design',
      elements: 'Elements',
      text: 'Text',
      uploads: 'Uploads',
      shapes: 'Shapes',
      photos: 'Photos',
      background: 'Background',
      templates: 'Templates',
      draw: 'Draw',
      ai: 'Zubizi AI',
      projects: 'Projects',
    };
    drawerTitle.textContent = names[activeTool];

    if (activeTool === 'design') {
      const kit = getBrandKit();
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Canvas Size</div>
          <div style="display:flex;align-items:center;justify-content:space-between;padding:0.65rem 0.75rem;border-radius:var(--radius-sm);background:var(--bg-subtle);font-size:0.84rem;">
            <span class="mono" style="font-weight:600;">${project.width} × ${project.height} px</span>
            <button type="button" class="btn btn-secondary btn-sm" id="dr-open-resize">Resize</button>
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Brand Kit · ${esc(kit.name)}</div>
          <div class="ed-swatch-grid">
            ${kit.colors.map((c) => `<button type="button" class="ed-swatch" style="background:${esc(c.hex)}" title="Apply ${esc(c.name)} (${esc(c.hex)})" data-apply-color="${esc(c.hex)}"></button>`).join('')}
          </div>
          <div style="display:flex;flex-direction:column;gap:0.35rem;margin-top:0.2rem;">
            <button type="button" class="btn btn-secondary btn-sm" id="dr-add-brand-logo" style="justify-content:flex-start;">
              <img src="/logo/zubizi-logo-circle.png" alt="" width="20" height="20" style="border-radius:50%;background:#fff;border:1px solid rgba(32,20,57,0.14);" />
              Insert Official Zubizi Logo
            </button>
            <a href="/brand" class="btn btn-ghost btn-sm" style="justify-content:flex-start;">Manage Brand Kit →</a>
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Quick Add Starter Layouts</div>
          ${DESIGN_TEMPLATES.slice(0, 4)
            .map(
              (t) => `<button type="button" class="card" style="padding:0.45rem;display:flex;align-items:center;gap:0.55rem;text-align:start;cursor:pointer;" data-apply-tpl="${esc(t.id)}">
                <div style="width:62px;height:44px;border-radius:5px;overflow:hidden;flex-shrink:0;background:var(--bg-subtle);">${renderPageToSvgString(t.pages[0], t.width, t.height).replace('<svg ', '<svg style="width:100%;height:100%;object-fit:contain;" ')}</div>
                <div style="min-width:0;"><div style="font-size:0.8rem;font-weight:600;" class="truncate">${esc(t.title)}</div><div class="muted" style="font-size:0.7rem;">${esc(t.category)}</div></div>
              </button>`
            )
            .join('')}
        </div>
      `;
      $('dr-open-resize')?.addEventListener('click', openResizeDialog);
      $('dr-add-brand-logo')?.addEventListener('click', () => {
        pushHistory();
        const img = createImageElement('/logo/zubizi-logo-circle.png', 256, 256, {
          name: 'Zubizi White-Circle Logo',
          x: Math.round(project.width * 0.08),
          y: Math.round(project.height * 0.08),
          width: Math.min(180, Math.round(project.width * 0.16)),
          height: Math.min(180, Math.round(project.width * 0.16)),
          cornerRadius: 999,
        });
        addElement(img);
      });
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-apply-color]').forEach((b) =>
        b.addEventListener('click', () => applyQuickColor(b.dataset.applyColor!))
      );
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-apply-tpl]').forEach((b) =>
        b.addEventListener('click', () => applyTemplateToCurrentProject(b.dataset.applyTpl!))
      );
      return;
    }

    if (activeTool === 'elements') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Lines & Arrows</div>
          <div class="ed-prop-row">
            <button type="button" class="btn btn-secondary btn-sm" id="el-add-line">Add Line</button>
            <button type="button" class="btn btn-secondary btn-sm" id="el-add-arrow">Add Arrow</button>
          </div>
          <div class="ed-prop-row">
            <button type="button" class="btn btn-secondary btn-sm" id="el-add-dashed">Dashed Line</button>
            <button type="button" class="btn btn-secondary btn-sm" id="el-add-dbl-arrow">Double Arrow</button>
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Vector Icons (${EDITOR_ICONS.length})</div>
          <div class="ed-shape-grid">
            ${EDITOR_ICONS.map(
              (ico) => `<button type="button" class="ed-shape-btn" data-add-icon="${esc(ico.id)}" title="${esc(ico.label)}" aria-label="Add ${esc(ico.label)} icon">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ico.path}</svg>
              </button>`
            ).join('')}
          </div>
        </div>
      `;
      $('el-add-line')?.addEventListener('click', () => addCenteredElement(createLineElement(false)));
      $('el-add-arrow')?.addEventListener('click', () => addCenteredElement(createLineElement(true)));
      $('el-add-dashed')?.addEventListener('click', () => addCenteredElement(createLineElement(false, { dash: 'dashed', name: 'Dashed Line' })));
      $('el-add-dbl-arrow')?.addEventListener('click', () => addCenteredElement(createLineElement(true, { arrowStart: true, name: 'Double Arrow' })));
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-add-icon]').forEach((b) =>
        b.addEventListener('click', () => addCenteredElement(createIconElement(b.dataset.addIcon!)))
      );
      return;
    }

    if (activeTool === 'shapes') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Geometric & Decorative Shapes</div>
          <div class="ed-shape-grid">
            ${SHAPE_KINDS.map(
              (s) => `<button type="button" class="ed-shape-btn" data-add-shape="${s.kind}" title="${s.label}" aria-label="Add ${s.label}">
                <svg viewBox="0 0 100 100" fill="currentColor">${shapeSvgGeometry(s.kind, 100, 100, s.kind === 'rounded-rect' ? 18 : 0)}</svg>
              </button>`
            ).join('')}
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Gradient Shapes</div>
          <div class="ed-gradient-grid">
            ${GRADIENT_PRESETS.slice(0, 4)
              .map(
                (gp, idx) =>
                  `<button type="button" class="ed-gradient-btn" style="background:${gradientToCss(gp.gradient)}" title="Add ${esc(gp.name)} card" data-add-grad-shape="${idx}"></button>`
              )
              .join('')}
          </div>
        </div>
      `;
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-add-shape]').forEach((b) =>
        b.addEventListener('click', () => addCenteredElement(createShapeElement(b.dataset.addShape as ShapeKind)))
      );
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-add-grad-shape]').forEach((b) =>
        b.addEventListener('click', () => {
          const gp = GRADIENT_PRESETS[Number(b.dataset.addGradShape)];
          addCenteredElement(createShapeElement('rounded-rect', { width: 420, height: 260, gradient: structuredClone(gp.gradient), name: gp.name }));
        })
      );
      return;
    }

    if (activeTool === 'text') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <button type="button" class="btn btn-primary" id="txt-add-heading" style="width:100%;">Add a heading</button>
          <button type="button" class="btn btn-secondary" id="txt-add-sub" style="width:100%;">Add a subheading</button>
          <button type="button" class="btn btn-secondary" id="txt-add-body" style="width:100%;">Add body text</button>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Editorial Pairings</div>
          <button type="button" class="card" style="padding:0.75rem;text-align:start;cursor:pointer;" id="txt-pair-luxury">
            <div style="font-family:'Playfair Display',serif;font-size:1.25rem;font-weight:700;">Luxury Drop</div>
            <div class="muted" style="font-size:0.76rem;letter-spacing:0.12em;">LIMITED EDITION · 2026</div>
          </button>
          <button type="button" class="card" style="padding:0.75rem;text-align:start;cursor:pointer;" id="txt-pair-bold">
            <div style="font-family:'Bebas Neue',sans-serif;font-size:1.5rem;letter-spacing:0.04em;color:#ED6126;">BOLD CAMPAIGN</div>
            <div class="muted" style="font-size:0.76rem;">High-impact poster & YouTube combo</div>
          </button>
        </div>
      `;
      $('txt-add-heading')?.addEventListener('click', () =>
        addCenteredElement(createTextElement({ text: 'Add a heading', fontSize: 78, fontWeight: 800, width: 640, height: 110, name: 'Heading' }))
      );
      $('txt-add-sub')?.addEventListener('click', () =>
        addCenteredElement(createTextElement({ text: 'Add a subheading', fontSize: 42, fontWeight: 600, width: 520, height: 70, name: 'Subheading' }))
      );
      $('txt-add-body')?.addEventListener('click', () =>
        addCenteredElement(createTextElement({ text: 'Write your message here. Double-click to edit text directly on the canvas.', fontSize: 28, fontWeight: 400, lineHeight: 1.45, width: 520, height: 130, name: 'Body Text' }))
      );
      $('txt-pair-luxury')?.addEventListener('click', () => {
        addCenteredElement(createTextElement({ text: 'Timeless Craft', fontFamily: "'Playfair Display', serif", fontSize: 82, fontWeight: 700, textAlign: 'center', width: 620, height: 120, name: 'Luxury Heading' }));
      });
      $('txt-pair-bold')?.addEventListener('click', () => {
        addCenteredElement(createTextElement({ text: 'CREATE WITHOUT LIMITS', fontFamily: "'Bebas Neue', sans-serif", fontSize: 96, fontWeight: 700, letterSpacing: 2, color: '#ED6126', textAlign: 'center', width: 700, height: 120, name: 'Display Headline' }));
      });
      return;
    }

    if (activeTool === 'uploads') {
      const assets = await listAssets();
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <button type="button" class="btn btn-primary" id="up-trigger-btn" style="width:100%;">Upload Images, SVG or Fonts</button>
          <p class="muted" style="font-size:0.74rem;text-align:center;">PNG, JPEG, WebP, GIF, SVG (sanitized), TTF/OTF/WOFF2. Stored locally in IndexedDB.</p>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Your Assets (${assets.length})</div>
          ${assets.length === 0 ? `<div class="empty-state" style="padding:1.4rem;"><span style="font-size:0.8rem;">No uploads yet. Drop files right onto the canvas or click Upload above.</span></div>` : `
            <div class="ed-photo-grid">
              ${assets
                .filter((a) => a.kind === 'image' || a.kind === 'svg')
                .map(
                  (a) => `<button type="button" class="ed-photo-item" data-insert-asset="${esc(a.id)}" title="Add ${esc(a.name)}">
                    <img src="${esc(a.dataUrl || '')}" alt="${esc(a.name)}" loading="lazy" />
                  </button>`
                )
                .join('')}
            </div>
            ${assets
              .filter((a) => a.kind === 'font')
              .map((a) => `<div class="badge badge-violet" style="width:100%;justify-content:space-between;">Font: ${esc(a.fontFamilyName || a.name)}</div>`)
              .join('')}
          `}
        </div>
      `;
      $('up-trigger-btn')?.addEventListener('click', () => fileInput.click());
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-insert-asset]').forEach((b) => {
        b.addEventListener('click', () => {
          const asset = assets.find((x) => x.id === b.dataset.insertAsset);
          if (asset?.dataUrl) {
            addCenteredElement(createImageElement(asset.dataUrl, asset.width || 600, asset.height || 400, { name: asset.name }));
          }
        });
      });
      return;
    }

    if (activeTool === 'photos') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Original Studio Backgrounds & Art</div>
          <p class="muted" style="font-size:0.74rem;">License-free built-in vector art ready for commercial campaigns, posters, and thumbnails.</p>
          <div class="ed-photo-grid">
            ${STOCK_ARTWORKS.map(
              (a) => `<button type="button" class="ed-photo-item" data-add-stock="${esc(a.id)}" title="Insert ${esc(a.label)}">
                <img src="${esc(a.dataUrl)}" alt="${esc(a.label)}" loading="lazy" />
              </button>`
            ).join('')}
          </div>
        </div>
      `;
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-add-stock]').forEach((b) => {
        b.addEventListener('click', () => {
          const art = STOCK_ARTWORKS.find((x) => x.id === b.dataset.addStock);
          if (art) addCenteredElement(createImageElement(art.dataUrl, art.width, art.height, { name: art.label }));
        });
      });
      return;
    }

    if (activeTool === 'background') {
      const bg = currentPage().background;
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Solid Color</div>
          <div class="ed-color-row">
            <input type="color" id="bg-color-pick" value="${bg.color.startsWith('#') ? bg.color : '#FFFFFF'}" aria-label="Background color" />
            <input type="text" id="bg-color-hex" class="input input-sm mono" value="${esc(bg.color)}" aria-label="Background hex value" />
          </div>
          <div class="ed-swatch-grid">
            ${COLOR_SWATCHES.map((c) => `<button type="button" class="ed-swatch" style="background:${c}" data-bg-solid="${c}" aria-label="Set background ${c}"></button>`).join('')}
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Gradients</div>
          <div class="ed-gradient-grid">
            ${GRADIENT_PRESETS.map(
              (gp, i) => `<button type="button" class="ed-gradient-btn" style="background:${gradientToCss(gp.gradient)}" title="${esc(gp.name)}" data-bg-grad="${i}"></button>`
            ).join('')}
          </div>
        </div>
        <div class="ed-panel-section">
          <div class="ed-panel-label">Surface Pattern</div>
          <div class="ed-prop-row">
            ${(['none', 'dots', 'grid', 'diagonal'] as const)
              .map(
                (pt) => `<button type="button" class="ed-seg-btn ${bg.pattern === pt ? 'is-active' : ''}" data-bg-pat="${pt}">${pt[0].toUpperCase() + pt.slice(1)}</button>`
              )
              .join('')}
          </div>
        </div>
      `;
      const applySolid = (hex: string) => {
        pushHistory();
        currentPage().background = { ...currentPage().background, mode: 'solid', color: hex, gradient: null };
        scheduleSave();
        renderCanvas();
        renderDrawer();
      };
      $('bg-color-pick')?.addEventListener('input', (e) => {
        currentPage().background = { ...currentPage().background, mode: 'solid', color: (e.target as HTMLInputElement).value, gradient: null };
        scheduleSave();
        renderCanvas();
      });
      $('bg-color-hex')?.addEventListener('change', (e) => applySolid((e.target as HTMLInputElement).value.trim() || '#FFFFFF'));
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-bg-solid]').forEach((b) =>
        b.addEventListener('click', () => applySolid(b.dataset.bgSolid!))
      );
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-bg-grad]').forEach((b) =>
        b.addEventListener('click', () => {
          pushHistory();
          const gp = GRADIENT_PRESETS[Number(b.dataset.bgGrad)];
          currentPage().background = { ...currentPage().background, mode: 'gradient', gradient: structuredClone(gp.gradient) };
          scheduleSave();
          renderCanvas();
        })
      );
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-bg-pat]').forEach((b) =>
        b.addEventListener('click', () => {
          pushHistory();
          currentPage().background = { ...currentPage().background, pattern: b.dataset.bgPat as 'none' | 'dots' | 'grid' | 'diagonal' };
          scheduleSave();
          renderCanvas();
          renderDrawer();
        })
      );
      return;
    }

    if (activeTool === 'templates') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Original Zubizi Templates (${DESIGN_TEMPLATES.length})</div>
          ${DESIGN_TEMPLATES.map(
            (t) => `<button type="button" class="card" style="padding:0.5rem;display:flex;flex-direction:column;gap:0.4rem;text-align:start;cursor:pointer;" data-tpl-load="${esc(t.id)}">
              <div style="width:100%;aspect-ratio:16/10;border-radius:6px;overflow:hidden;background:var(--bg-subtle);display:grid;place-items:center;">${renderPageToSvgString(t.pages[0], t.width, t.height).replace('<svg ', '<svg style="width:100%;height:100%;object-fit:contain;" ')}</div>
              <div><div style="font-size:0.82rem;font-weight:600;">${esc(t.title)}</div><div class="muted" style="font-size:0.7rem;">${esc(t.formatLabel)}</div></div>
            </button>`
          ).join('')}
        </div>
      `;
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-tpl-load]').forEach((b) =>
        b.addEventListener('click', () => applyTemplateToCurrentProject(b.dataset.tplLoad!))
      );
      return;
    }

    if (activeTool === 'draw') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Freehand Brush Mode</div>
          <p class="muted" style="font-size:0.78rem;">Draw directly on the canvas. Each stroke becomes an editable vector layer you can move, resize, or delete.</p>
          <div class="ed-prop-row-3">
            <button type="button" class="ed-seg-btn ${drawMode === 'pen' ? 'is-active' : ''}" data-draw-mode="pen">Pen</button>
            <button type="button" class="ed-seg-btn ${drawMode === 'highlighter' ? 'is-active' : ''}" data-draw-mode="highlighter">Highlight</button>
            <button type="button" class="ed-seg-btn ${drawMode === 'eraser' ? 'is-active' : ''}" data-draw-mode="eraser">Eraser</button>
          </div>
          <div class="field">
            <label class="field-label" for="draw-color">Brush Color</label>
            <div class="ed-color-row">
              <input type="color" id="draw-color" value="${drawColor}" />
              <div class="ed-swatch-grid" style="flex:1;grid-template-columns:repeat(6,1fr);">
                ${['#1F1338', '#7C3AED', '#ED6126', '#38BDF8', '#10B981', '#FACC15']
                  .map((c) => `<button type="button" class="ed-swatch" style="background:${c}" data-draw-swatch="${c}"></button>`)
                  .join('')}
              </div>
            </div>
          </div>
          <div class="field">
            <label class="field-label" for="draw-size">Brush Width (${drawSize}px)</label>
            <input type="range" id="draw-size" min="2" max="48" value="${drawSize}" />
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="draw-done-btn">Done Drawing (Back to Select)</button>
        </div>
      `;
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-draw-mode]').forEach((b) =>
        b.addEventListener('click', () => { drawMode = b.dataset.drawMode as typeof drawMode; renderDrawer(); })
      );
      drawerBody.querySelectorAll<HTMLButtonElement>('[data-draw-swatch]').forEach((b) =>
        b.addEventListener('click', () => { drawColor = b.dataset.drawSwatch!; renderDrawer(); })
      );
      $('draw-color')?.addEventListener('input', (e) => { drawColor = (e.target as HTMLInputElement).value; });
      $('draw-size')?.addEventListener('input', (e) => { drawSize = Number((e.target as HTMLInputElement).value); });
      $('draw-done-btn')?.addEventListener('click', () => switchTool('design'));
      return;
    }

    if (activeTool === 'ai') {
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <div class="ed-panel-label">Zubizi AI Assistant</div>
          <div id="ed-ai-status" class="provider-notice" style="font-size:0.78rem;padding:0.65rem 0.75rem;">
            <div>Checking connected AI provider…</div>
          </div>
          <div class="field">
            <label class="field-label" for="ed-ai-prompt">Ask Zubizi AI</label>
            <textarea id="ed-ai-prompt" class="textarea" style="min-height:80px;" placeholder="e.g. Suggest a punchy headline and palette for a minimalist clothing sale post"></textarea>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="ed-ai-send">Ask Zubizi AI</button>
          <div id="ed-ai-output" style="font-size:0.8rem;line-height:1.5;"></div>
          <div style="display:flex;gap:0.4rem;flex-wrap:wrap;padding-top:0.4rem;border-top:1px solid var(--border-subtle);">
            <a href="/ai" class="btn btn-secondary btn-sm">Open Zubizi AI</a>
            <a href="/ai/image" class="btn btn-ghost btn-sm">AI Image</a>
            <a href="/flow" class="btn btn-ghost btn-sm">Flow</a>
          </div>
        </div>
      `;
      const statusBox = $('ed-ai-status')!;
      void fetchProviderStatus().then((st) => {
        if (!statusBox.isConnected) return;
        if (st?.text?.configured) {
          statusBox.classList.add('is-connected');
          statusBox.innerHTML = `<div><strong>Connected: ${esc(st.text.activeProvider || 'AI')}</strong>Server-side provider ready.</div>`;
        } else {
          statusBox.innerHTML = `<div><strong>No AI provider connected</strong>Configure <code>OLLAMA_BASE_URL</code> or an API key in <code>.env</code>. See <a href="/settings" style="text-decoration:underline;">Settings</a>.</div>`;
        }
      });
      $('ed-ai-send')?.addEventListener('click', async () => {
        const prompt = ($<HTMLTextAreaElement>('ed-ai-prompt')?.value || '').trim();
        const out = $('ed-ai-output')!;
        if (!prompt) return;
        out.textContent = 'Contacting server provider…';
        try {
          const res = await fetch('/api/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ mode: 'design', message: prompt }),
          });
          const data = await res.json();
          if (!res.ok || !data.ok) {
            out.innerHTML = `<div class="provider-notice"><div><strong>Provider Unavailable</strong>${esc(data.error || 'No AI provider configured.')}</div></div>`;
          } else {
            out.innerHTML = `<div class="card" style="padding:0.7rem;white-space:pre-wrap;">${esc(data.text || '')}</div>`;
          }
        } catch {
          out.textContent = 'Unable to reach /api/ai/chat endpoint.';
        }
      });
      return;
    }

    if (activeTool === 'projects') {
      const all = listProjects();
      drawerBody.innerHTML = `
        <div class="ed-panel-section">
          <button type="button" class="btn btn-primary btn-sm" id="prj-new-blank">+ New Blank Design</button>
          <div class="ed-panel-label">Switch Project (${all.length})</div>
          ${all
            .map(
              (p) => `<a href="/editor/${esc(p.id)}" class="card" style="padding:0.6rem 0.7rem;display:flex;justify-content:space-between;align-items:center;border-color:${p.id === project.id ? 'var(--zb-violet)' : 'var(--border-subtle)'};">
                <div style="min-width:0;"><div style="font-size:0.82rem;font-weight:600;" class="truncate">${esc(p.title)}</div><div class="muted mono" style="font-size:0.68rem;">${p.width}×${p.height} · ${p.pages.length}p</div></div>
              </a>`
            )
            .join('')}
        </div>
      `;
      $('prj-new-blank')?.addEventListener('click', () => {
        const np = createProject({ title: 'Untitled Design', width: project.width, height: project.height });
        saveProject(np);
        window.location.href = `/editor/${np.id}`;
      });
    }
  };

  // RENDER RIGHT INSPECTOR (Properties + Layers)
  const renderInspector = () => {
    if (inspectorTab === 'layers') {
      const page = currentPage();
      const reversed = [...page.elements].reverse();
      inspectorBody.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span class="ed-panel-label">Layers (${page.elements.length})</span>
          ${selectedIds.length > 1 ? `<button type="button" class="btn btn-secondary btn-sm" id="ly-group-btn">Group/Ungroup</button>` : ''}
        </div>
        ${reversed.length === 0 ? `<div class="empty-state" style="padding:1.5rem;"><span style="font-size:0.8rem;">No layers on this page yet.</span></div>` : `
          <div class="ed-layer-list">
            ${reversed
              .map(
                (el) => `<div class="ed-layer-item" data-layer-id="${esc(el.id)}" data-selected="${selectedIds.includes(el.id)}">
                  <span class="ed-layer-name">${esc(el.name)}${el.groupId ? ' ⬡' : ''}</span>
                  <button type="button" class="ed-layer-icon-btn" data-ly-up="${esc(el.id)}" title="Move up" aria-label="Move layer up">↑</button>
                  <button type="button" class="ed-layer-icon-btn" data-ly-down="${esc(el.id)}" title="Move down" aria-label="Move layer down">↓</button>
                  <button type="button" class="ed-layer-icon-btn" data-ly-eye="${esc(el.id)}" title="${el.hidden ? 'Show' : 'Hide'}" aria-label="Toggle visibility">${el.hidden ? '○' : '●'}</button>
                  <button type="button" class="ed-layer-icon-btn" data-ly-lock="${esc(el.id)}" title="${el.locked ? 'Unlock' : 'Lock'}" aria-label="Toggle lock">${el.locked ? '🔒' : '🔓'}</button>
                </div>`
              )
              .join('')}
          </div>
        `}
      `;
      $('ly-group-btn')?.addEventListener('click', toggleGroupSelection);
      inspectorBody.querySelectorAll<HTMLElement>('[data-layer-id]').forEach((row) => {
        row.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('button')) return;
          const id = row.dataset.layerId!;
          if (e.shiftKey) {
            selectedIds = selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
          } else {
            selectedIds = [id];
          }
          renderAll();
        });
      });
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ly-up]').forEach((b) =>
        b.addEventListener('click', () => moveLayerStep(b.dataset.lyUp!, 1))
      );
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ly-down]').forEach((b) =>
        b.addEventListener('click', () => moveLayerStep(b.dataset.lyDown!, -1))
      );
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ly-eye]').forEach((b) =>
        b.addEventListener('click', () => {
          const el = currentPage().elements.find((x) => x.id === b.dataset.lyEye);
          if (!el) return;
          pushHistory();
          el.hidden = !el.hidden;
          scheduleSave();
          renderAll();
        })
      );
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ly-lock]').forEach((b) =>
        b.addEventListener('click', () => {
          const el = currentPage().elements.find((x) => x.id === b.dataset.lyLock);
          if (!el) return;
          pushHistory();
          el.locked = !el.locked;
          scheduleSave();
          renderAll();
        })
      );
      return;
    }

    const el = primarySelected();
    if (!el) {
      inspectorBody.innerHTML = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Canvas Properties</div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label>Width</label><input class="input input-sm mono" value="${project.width}" readonly /></div>
            <div class="ed-prop-field"><label>Height</label><input class="input input-sm mono" value="${project.height}" readonly /></div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="insp-resize-btn">Resize Canvas</button>
        </div>
        <div class="ed-prop-group">
          <div class="ed-panel-label">Quick Tips</div>
          <p class="muted" style="font-size:0.78rem;line-height:1.5;">
            • Select an element to edit Position, Size, Rotation, Opacity, Color, Typography, Border, Shadow, or Image Crop.<br/>
            • Hold <kbd>Shift</kbd> to multi-select or keep aspect ratio.<br/>
            • Press <kbd>Space</kbd> + drag to pan the viewport.
          </p>
        </div>
      `;
      $('insp-resize-btn')?.addEventListener('click', openResizeDialog);
      return;
    }

    const allFonts = [
      ...FONT_OPTIONS,
      ...customFonts.map((f) => ({ label: `${f} (Uploaded)`, value: `'${f}', sans-serif`, category: 'Uploaded' })),
    ];

    let specificHtml = '';
    if (el.type === 'text') {
      const te = el as TextElement;
      specificHtml = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Typography</div>
          <div class="ed-prop-field">
            <label for="p-font">Font Family</label>
            <select id="p-font" class="select input-sm">
              ${allFonts.map((f) => `<option value="${esc(f.value)}" ${te.fontFamily === f.value ? 'selected' : ''}>${esc(f.label)}</option>`).join('')}
            </select>
          </div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label for="p-fsize">Size (px)</label><input type="number" id="p-fsize" class="input input-sm mono" min="8" max="420" value="${Math.round(te.fontSize)}" /></div>
            <div class="ed-prop-field"><label for="p-fweight">Weight</label>
              <select id="p-fweight" class="select input-sm">
                ${[400, 500, 600, 700, 800, 900].map((w) => `<option value="${w}" ${te.fontWeight === w ? 'selected' : ''}>${w}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="ed-seg-row">
            <button type="button" class="ed-seg-btn" id="p-bold" aria-pressed="${te.fontWeight >= 700}"><strong>B</strong></button>
            <button type="button" class="ed-seg-btn" id="p-italic" aria-pressed="${te.fontStyle === 'italic'}"><em>I</em></button>
            <button type="button" class="ed-seg-btn" id="p-under" aria-pressed="${te.textDecoration === 'underline'}"><u>U</u></button>
            <button type="button" class="ed-seg-btn" id="p-strike" aria-pressed="${te.textDecoration === 'line-through'}"><s>S</s></button>
            <button type="button" class="ed-seg-btn" data-talign="left" aria-pressed="${te.textAlign === 'left'}">L</button>
            <button type="button" class="ed-seg-btn" data-talign="center" aria-pressed="${te.textAlign === 'center'}">C</button>
            <button type="button" class="ed-seg-btn" data-talign="right" aria-pressed="${te.textAlign === 'right'}">R</button>
          </div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label for="p-lh">Line Height</label><input type="number" id="p-lh" class="input input-sm mono" step="0.05" min="0.7" max="3" value="${te.lineHeight}" /></div>
            <div class="ed-prop-field"><label for="p-ls">Letter Spacing</label><input type="number" id="p-ls" class="input input-sm mono" step="0.5" min="-6" max="30" value="${te.letterSpacing}" /></div>
          </div>
          <div class="ed-prop-field">
            <label for="p-tcol">Text Color</label>
            <div class="ed-color-row">
              <input type="color" id="p-tcol" value="${te.color.startsWith('#') ? te.color : '#1F1338'}" />
              <input type="text" id="p-tcol-hex" class="input input-sm mono" value="${esc(te.color)}" />
            </div>
          </div>
        </div>
      `;
    } else if (el.type === 'shape') {
      const se = el as ShapeElement;
      const hasGrad = Boolean(se.gradient);
      const stop0 = se.gradient?.stops?.[0]?.color || se.fill || '#7C3AED';
      const stop1 = se.gradient?.stops?.[1]?.color || '#38BDF8';
      specificHtml = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Fill & Gradient</div>
          <div class="ed-seg-row">
            <button type="button" class="ed-seg-btn ${!hasGrad ? 'is-active' : ''}" id="p-fill-solid">Solid</button>
            <button type="button" class="ed-seg-btn ${hasGrad ? 'is-active' : ''}" id="p-fill-grad">Gradient</button>
          </div>
          ${!hasGrad ? `
            <div class="ed-color-row">
              <input type="color" id="p-scol" value="${se.fill.startsWith('#') ? se.fill : '#7C3AED'}" />
              <input type="text" id="p-scol-hex" class="input input-sm mono" value="${esc(se.fill)}" />
            </div>
          ` : `
            <div class="ed-prop-row">
              <div class="ed-prop-field"><label>Start</label><input type="color" id="p-g0" value="${stop0}" /></div>
              <div class="ed-prop-field"><label>End</label><input type="color" id="p-g1" value="${stop1}" /></div>
            </div>
            <div class="ed-prop-field"><label for="p-gangle">Angle (${se.gradient?.angle || 135}°)</label><input type="range" id="p-gangle" min="0" max="360" value="${se.gradient?.angle || 135}" /></div>
          `}
        </div>
      `;
    } else if (el.type === 'line' || el.type === 'arrow') {
      const le = el as LineElement;
      specificHtml = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Line / Arrow</div>
          <div class="ed-color-row">
            <input type="color" id="p-lcol" value="${le.color.startsWith('#') ? le.color : '#1F1338'}" />
            <input type="number" id="p-lw" class="input input-sm mono" min="1" max="40" value="${le.strokeWidth}" title="Stroke Width" />
          </div>
          <div class="ed-prop-row">
            <button type="button" class="ed-seg-btn" id="p-arr-s" aria-pressed="${le.arrowStart}">Start Arrow</button>
            <button type="button" class="ed-seg-btn" id="p-arr-e" aria-pressed="${le.arrowEnd}">End Arrow</button>
          </div>
        </div>
      `;
    } else if (el.type === 'icon') {
      specificHtml = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Icon Style</div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label>Stroke</label><input type="color" id="p-ico-stroke" value="${el.strokeColor.startsWith('#') ? el.strokeColor : '#7C3AED'}" /></div>
            <div class="ed-prop-field"><label>Fill</label><input type="color" id="p-ico-fill" value="${el.fill.startsWith('#') ? el.fill : '#ffffff'}" /></div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="p-ico-nofill">Transparent Fill</button>
        </div>
      `;
    } else if (el.type === 'image') {
      const ie = el as ImageElement;
      specificHtml = `
        <div class="ed-prop-group">
          <div class="ed-panel-label">Image Crop & Fit</div>
          <div class="ed-prop-row-3">
            ${(['cover', 'contain', 'fill'] as const).map((f) => `<button type="button" class="ed-seg-btn ${ie.fit === f ? 'is-active' : ''}" data-ifit="${f}">${f}</button>`).join('')}
          </div>
          <div class="ed-prop-field"><label>Zoom Crop (${ie.crop.scale.toFixed(1)}×)</label><input type="range" id="p-ic-scale" min="1" max="3" step="0.05" value="${ie.crop.scale}" /></div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label>Crop Top</label><input type="range" id="p-ic-t" min="0" max="0.4" step="0.01" value="${ie.crop.top}" /></div>
            <div class="ed-prop-field"><label>Crop Bottom</label><input type="range" id="p-ic-b" min="0" max="0.4" step="0.01" value="${ie.crop.bottom}" /></div>
          </div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label>Crop Left</label><input type="range" id="p-ic-l" min="0" max="0.4" step="0.01" value="${ie.crop.left}" /></div>
            <div class="ed-prop-field"><label>Crop Right</label><input type="range" id="p-ic-r" min="0" max="0.4" step="0.01" value="${ie.crop.right}" /></div>
          </div>
          <button type="button" class="btn btn-ghost btn-sm" id="p-ic-reset">Reset Crop</button>
        </div>
        <div class="ed-prop-group">
          <div class="ed-panel-label">Adjustments</div>
          <div class="ed-prop-field"><label>Brightness (${Math.round(ie.filterBrightness * 100)}%)</label><input type="range" id="p-if-br" min="0.5" max="1.6" step="0.05" value="${ie.filterBrightness}" /></div>
          <div class="ed-prop-field"><label>Contrast (${Math.round(ie.filterContrast * 100)}%)</label><input type="range" id="p-if-ct" min="0.5" max="1.6" step="0.05" value="${ie.filterContrast}" /></div>
          <div class="ed-prop-field"><label>Saturation (${Math.round(ie.filterSaturate * 100)}%)</label><input type="range" id="p-if-sat" min="0" max="2" step="0.05" value="${ie.filterSaturate}" /></div>
          <div class="ed-prop-field"><label>Blur (${ie.filterBlur}px)</label><input type="range" id="p-if-bl" min="0" max="16" step="0.5" value="${ie.filterBlur}" /></div>
        </div>
      `;
    }

    inspectorBody.innerHTML = `
      ${specificHtml}

      <div class="ed-prop-group">
        <div class="ed-panel-label">Position & Align</div>
        <div class="ed-prop-row-3">
          <button type="button" class="ed-seg-btn" data-align="left" title="Align Left">⇤</button>
          <button type="button" class="ed-seg-btn" data-align="centerX" title="Center Horizontally">↔</button>
          <button type="button" class="ed-seg-btn" data-align="right" title="Align Right">⇥</button>
          <button type="button" class="ed-seg-btn" data-align="top" title="Align Top">⤒</button>
          <button type="button" class="ed-seg-btn" data-align="centerY" title="Center Vertically">↕</button>
          <button type="button" class="ed-seg-btn" data-align="bottom" title="Align Bottom">⤓</button>
        </div>
        <div class="ed-prop-row">
          <div class="ed-prop-field"><label for="p-x">X</label><input type="number" id="p-x" class="input input-sm mono" value="${Math.round(el.x)}" /></div>
          <div class="ed-prop-field"><label for="p-y">Y</label><input type="number" id="p-y" class="input input-sm mono" value="${Math.round(el.y)}" /></div>
          <div class="ed-prop-field"><label for="p-w">W</label><input type="number" id="p-w" class="input input-sm mono" min="8" value="${Math.round(el.width)}" /></div>
          <div class="ed-prop-field"><label for="p-h">H</label><input type="number" id="p-h" class="input input-sm mono" min="8" value="${Math.round(el.height)}" /></div>
        </div>
        <div class="ed-prop-row">
          <div class="ed-prop-field"><label for="p-rot">Rotation (°)</label><input type="number" id="p-rot" class="input input-sm mono" value="${Math.round(el.rotation)}" /></div>
          <div class="ed-prop-field"><label>Flip</label>
            <div class="ed-seg-row">
              <button type="button" class="ed-seg-btn" id="p-flip-x" aria-pressed="${Boolean(el.flipX)}">H</button>
              <button type="button" class="ed-seg-btn" id="p-flip-y" aria-pressed="${Boolean(el.flipY)}">V</button>
            </div>
          </div>
        </div>
        <div class="ed-prop-field"><label for="p-op">Opacity (${Math.round(el.opacity * 100)}%)</label><input type="range" id="p-op" min="0" max="1" step="0.02" value="${el.opacity}" /></div>
      </div>

      <div class="ed-prop-group">
        <div class="ed-panel-label">Border & Corner Radius</div>
        <div class="ed-prop-row">
          <div class="ed-prop-field"><label for="p-bw">Border Width</label><input type="number" id="p-bw" class="input input-sm mono" min="0" max="40" value="${el.stroke?.width || 0}" /></div>
          <div class="ed-prop-field"><label for="p-rad">Radius (px)</label><input type="number" id="p-rad" class="input input-sm mono" min="0" max="500" value="${el.cornerRadius || 0}" /></div>
        </div>
        <div class="ed-color-row">
          <input type="color" id="p-bc" value="${el.stroke?.color?.startsWith('#') ? el.stroke.color : '#1F1338'}" />
          <select id="p-bdash" class="select input-sm">
            <option value="solid" ${el.stroke?.dash === 'solid' ? 'selected' : ''}>Solid</option>
            <option value="dashed" ${el.stroke?.dash === 'dashed' ? 'selected' : ''}>Dashed</option>
            <option value="dotted" ${el.stroke?.dash === 'dotted' ? 'selected' : ''}>Dotted</option>
          </select>
        </div>
      </div>

      <div class="ed-prop-group">
        <label style="display:flex;align-items:center;justify-content:space-between;font-size:0.78rem;font-weight:700;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.06em;">
          Drop Shadow
          <input type="checkbox" id="p-sh-en" ${el.shadow?.enabled ? 'checked' : ''} />
        </label>
        ${el.shadow?.enabled ? `
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label for="p-sh-b">Blur</label><input type="number" id="p-sh-b" class="input input-sm mono" min="0" max="80" value="${el.shadow.blur}" /></div>
            <div class="ed-prop-field"><label for="p-sh-y">Offset Y</label><input type="number" id="p-sh-y" class="input input-sm mono" min="-60" max="60" value="${el.shadow.offsetY}" /></div>
          </div>
          <div class="ed-prop-row">
            <div class="ed-prop-field"><label for="p-sh-x">Offset X</label><input type="number" id="p-sh-x" class="input input-sm mono" min="-60" max="60" value="${el.shadow.offsetX}" /></div>
            <div class="ed-prop-field"><label for="p-sh-c">Color</label><input type="color" id="p-sh-c" value="#120a28" /></div>
          </div>
        ` : ''}
      </div>
    `;

    // Bind common props
    const bindNum = (id: string, cb: (v: number) => void, rerender = false) => {
      $(id)?.addEventListener('change', (e) => {
        const v = Number((e.target as HTMLInputElement).value);
        if (Number.isNaN(v)) return;
        pushHistory();
        cb(v);
        scheduleSave();
        if (rerender) renderAll();
        else renderCanvas();
      });
    };
    bindNum('p-x', (v) => (el.x = v));
    bindNum('p-y', (v) => (el.y = v));
    bindNum('p-w', (v) => (el.width = Math.max(8, v)));
    bindNum('p-h', (v) => (el.height = Math.max(8, v)));
    bindNum('p-rot', (v) => (el.rotation = v));
    bindNum('p-bw', (v) => (el.stroke.width = Math.max(0, v)));
    bindNum('p-rad', (v) => (el.cornerRadius = Math.max(0, v)));
    bindNum('p-sh-b', (v) => (el.shadow.blur = Math.max(0, v)));
    bindNum('p-sh-x', (v) => (el.shadow.offsetX = v));
    bindNum('p-sh-y', (v) => (el.shadow.offsetY = v));

    $('p-op')?.addEventListener('input', (e) => { el.opacity = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
    $('p-flip-x')?.addEventListener('click', () => { pushHistory(); el.flipX = !el.flipX; scheduleSave(); renderAll(); });
    $('p-flip-y')?.addEventListener('click', () => { pushHistory(); el.flipY = !el.flipY; scheduleSave(); renderAll(); });
    $('p-bc')?.addEventListener('input', (e) => { el.stroke.color = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });
    $('p-bdash')?.addEventListener('change', (e) => { pushHistory(); el.stroke.dash = (e.target as HTMLSelectElement).value as 'solid' | 'dashed' | 'dotted'; scheduleSave(); renderCanvas(); });
    $('p-sh-en')?.addEventListener('change', (e) => { pushHistory(); el.shadow.enabled = (e.target as HTMLInputElement).checked; scheduleSave(); renderAll(); });
    $('p-sh-c')?.addEventListener('input', (e) => { el.shadow.color = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });

    inspectorBody.querySelectorAll<HTMLButtonElement>('[data-align]').forEach((b) => {
      b.addEventListener('click', () => {
        pushHistory();
        const a = b.dataset.align;
        if (a === 'left') el.x = 0;
        if (a === 'centerX') el.x = (project.width - el.width) / 2;
        if (a === 'right') el.x = project.width - el.width;
        if (a === 'top') el.y = 0;
        if (a === 'centerY') el.y = (project.height - el.height) / 2;
        if (a === 'bottom') el.y = project.height - el.height;
        scheduleSave();
        renderAll();
      });
    });

    // Type-specific bindings
    if (el.type === 'text') {
      const te = el as TextElement;
      $('p-font')?.addEventListener('change', (e) => { pushHistory(); te.fontFamily = (e.target as HTMLSelectElement).value; scheduleSave(); renderCanvas(); });
      bindNum('p-fsize', (v) => (te.fontSize = Math.max(8, Math.min(420, v))));
      $('p-fweight')?.addEventListener('change', (e) => { pushHistory(); te.fontWeight = Number((e.target as HTMLSelectElement).value); scheduleSave(); renderCanvas(); });
      $('p-bold')?.addEventListener('click', () => { pushHistory(); te.fontWeight = te.fontWeight >= 700 ? 400 : 800; scheduleSave(); renderAll(); });
      $('p-italic')?.addEventListener('click', () => { pushHistory(); te.fontStyle = te.fontStyle === 'italic' ? 'normal' : 'italic'; scheduleSave(); renderAll(); });
      $('p-under')?.addEventListener('click', () => { pushHistory(); te.textDecoration = te.textDecoration === 'underline' ? 'none' : 'underline'; scheduleSave(); renderAll(); });
      $('p-strike')?.addEventListener('click', () => { pushHistory(); te.textDecoration = te.textDecoration === 'line-through' ? 'none' : 'line-through'; scheduleSave(); renderAll(); });
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-talign]').forEach((b) =>
        b.addEventListener('click', () => { pushHistory(); te.textAlign = b.dataset.talign as TextElement['textAlign']; scheduleSave(); renderAll(); })
      );
      bindNum('p-lh', (v) => (te.lineHeight = Math.max(0.7, Math.min(3, v))));
      bindNum('p-ls', (v) => (te.letterSpacing = v));
      $('p-tcol')?.addEventListener('input', (e) => { te.color = (e.target as HTMLInputElement).value; te.gradient = null; scheduleSave(); renderCanvas(); });
      $('p-tcol-hex')?.addEventListener('change', (e) => { pushHistory(); te.color = (e.target as HTMLInputElement).value.trim(); te.gradient = null; scheduleSave(); renderCanvas(); });
    } else if (el.type === 'shape') {
      const se = el as ShapeElement;
      $('p-fill-solid')?.addEventListener('click', () => { pushHistory(); se.gradient = null; scheduleSave(); renderAll(); });
      $('p-fill-grad')?.addEventListener('click', () => {
        pushHistory();
        se.gradient = { type: 'linear', angle: 135, stops: [{ offset: 0, color: se.fill.startsWith('#') ? se.fill : '#7C3AED' }, { offset: 100, color: '#38BDF8' }] };
        scheduleSave();
        renderAll();
      });
      $('p-scol')?.addEventListener('input', (e) => { se.fill = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });
      $('p-scol-hex')?.addEventListener('change', (e) => { pushHistory(); se.fill = (e.target as HTMLInputElement).value.trim(); scheduleSave(); renderCanvas(); });
      $('p-g0')?.addEventListener('input', (e) => { if (se.gradient) { se.gradient.stops[0].color = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); } });
      $('p-g1')?.addEventListener('input', (e) => { if (se.gradient) { se.gradient.stops[1].color = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); } });
      $('p-gangle')?.addEventListener('input', (e) => { if (se.gradient) { se.gradient.angle = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); } });
    } else if (el.type === 'line' || el.type === 'arrow') {
      const le = el as LineElement;
      $('p-lcol')?.addEventListener('input', (e) => { le.color = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });
      bindNum('p-lw', (v) => (le.strokeWidth = Math.max(1, v)));
      $('p-arr-s')?.addEventListener('click', () => { pushHistory(); le.arrowStart = !le.arrowStart; scheduleSave(); renderAll(); });
      $('p-arr-e')?.addEventListener('click', () => { pushHistory(); le.arrowEnd = !le.arrowEnd; scheduleSave(); renderAll(); });
    } else if (el.type === 'icon') {
      $('p-ico-stroke')?.addEventListener('input', (e) => { el.strokeColor = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });
      $('p-ico-fill')?.addEventListener('input', (e) => { el.fill = (e.target as HTMLInputElement).value; scheduleSave(); renderCanvas(); });
      $('p-ico-nofill')?.addEventListener('click', () => { pushHistory(); el.fill = 'none'; scheduleSave(); renderCanvas(); });
    } else if (el.type === 'image') {
      const ie = el as ImageElement;
      inspectorBody.querySelectorAll<HTMLButtonElement>('[data-ifit]').forEach((b) =>
        b.addEventListener('click', () => { pushHistory(); ie.fit = b.dataset.ifit as ImageElement['fit']; scheduleSave(); renderAll(); })
      );
      $('p-ic-scale')?.addEventListener('input', (e) => { ie.crop.scale = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-ic-t')?.addEventListener('input', (e) => { ie.crop.top = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-ic-b')?.addEventListener('input', (e) => { ie.crop.bottom = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-ic-l')?.addEventListener('input', (e) => { ie.crop.left = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-ic-r')?.addEventListener('input', (e) => { ie.crop.right = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-ic-reset')?.addEventListener('click', () => { pushHistory(); ie.crop = { top: 0, right: 0, bottom: 0, left: 0, scale: 1, panX: 0, panY: 0 }; scheduleSave(); renderAll(); });
      $('p-if-br')?.addEventListener('input', (e) => { ie.filterBrightness = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-if-ct')?.addEventListener('input', (e) => { ie.filterContrast = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-if-sat')?.addEventListener('input', (e) => { ie.filterSaturate = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
      $('p-if-bl')?.addEventListener('input', (e) => { ie.filterBlur = Number((e.target as HTMLInputElement).value); scheduleSave(); renderCanvas(); });
    }
  };

  const renderAll = () => {
    titleInput.value = project.title;
    renderCanvas();
    renderPagesStrip();
    renderContextBar();
    renderInspector();
  };

  // ELEMENT MUTATIONS
  const addElement = (el: DesignElement) => {
    pushHistory();
    currentPage().elements.push(el);
    selectedIds = [el.id];
    scheduleSave();
    renderAll();
  };

  const addCenteredElement = (el: DesignElement) => {
    el.x = Math.round((project.width - el.width) / 2);
    el.y = Math.round((project.height - el.height) / 2);
    addElement(el);
  };

  const applyQuickColor = (hex: string) => {
    const sel = selectedElements();
    if (!sel.length) {
      pushHistory();
      currentPage().background = { ...currentPage().background, mode: 'solid', color: hex, gradient: null };
      scheduleSave();
      renderCanvas();
      return;
    }
    pushHistory();
    sel.forEach((e) => {
      if (e.type === 'text') e.color = hex;
      else if (e.type === 'shape') { e.fill = hex; e.gradient = null; }
      else if (e.type === 'line' || e.type === 'arrow') e.color = hex;
      else if (e.type === 'icon') e.strokeColor = hex;
    });
    scheduleSave();
    renderAll();
  };

  const applyTemplateToCurrentProject = (templateId: string) => {
    const tpl = DESIGN_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    pushHistory();
    project.width = tpl.width;
    project.height = tpl.height;
    project.pages = structuredClone(tpl.pages);
    activePageIdx = 0;
    selectedIds = [];
    scheduleSave();
    fitZoom();
    renderAll();
    showToast(`Applied "${tpl.title}"`, 'success');
  };

  const duplicateSelection = () => {
    const sel = selectedElements();
    if (!sel.length) return;
    pushHistory();
    const newIds: string[] = [];
    for (const el of sel) {
      const copy: DesignElement = { ...structuredClone(el), id: createId(el.type.slice(0, 3)), x: el.x + 28, y: el.y + 28, locked: false };
      currentPage().elements.push(copy);
      newIds.push(copy.id);
    }
    selectedIds = newIds;
    scheduleSave();
    renderAll();
  };

  const deleteSelection = () => {
    if (!selectedIds.length) return;
    pushHistory();
    currentPage().elements = currentPage().elements.filter((e) => !selectedIds.includes(e.id));
    selectedIds = [];
    cropModeElId = null;
    scheduleSave();
    renderAll();
  };

  const reorderSelection = (dir: 'forward' | 'back') => {
    if (!selectedIds.length) return;
    pushHistory();
    const els = currentPage().elements;
    const picked = els.filter((e) => selectedIds.includes(e.id));
    const rest = els.filter((e) => !selectedIds.includes(e.id));
    currentPage().elements = dir === 'forward' ? [...rest, ...picked] : [...picked, ...rest];
    scheduleSave();
    renderAll();
  };

  const moveLayerStep = (id: string, delta: number) => {
    const els = currentPage().elements;
    const idx = els.findIndex((e) => e.id === id);
    const target = idx + delta;
    if (idx < 0 || target < 0 || target >= els.length) return;
    pushHistory();
    [els[idx], els[target]] = [els[target], els[idx]];
    scheduleSave();
    renderAll();
  };

  const toggleGroupSelection = () => {
    const sel = selectedElements();
    if (sel.length < 2) return;
    pushHistory();
    const allGrouped = sel.every((e) => e.groupId && e.groupId === sel[0].groupId);
    const gid = allGrouped ? undefined : createId('grp');
    sel.forEach((e) => (e.groupId = gid));
    scheduleSave();
    renderAll();
    showToast(gid ? `Grouped ${sel.length} layers` : 'Ungrouped layers', 'info', 1800);
  };

  // POINTER INTERACTIONS: Drag, Resize, Rotate, Marquee, Pan
  const toCanvasCoords = (clientX: number, clientY: number) => {
    const r = frame.getBoundingClientRect();
    return { x: (clientX - r.left) / zoom, y: (clientY - r.top) / zoom };
  };

  const computeSnapping = (moving: DesignElement[], dx: number, dy: number) => {
    const activeGuides: GuideLine[] = [];
    const others = currentPage().elements.filter((e) => !moving.some((m) => m.id === e.id) && !e.hidden);
    const snapX = [0, project.width / 2, project.width, ...others.flatMap((o) => [o.x, o.x + o.width / 2, o.x + o.width])];
    const snapY = [0, project.height / 2, project.height, ...others.flatMap((o) => [o.y, o.y + o.height / 2, o.y + o.height])];

    const m0 = moving[0];
    let ndx = dx;
    let ndy = dy;
    const thr = 7 / zoom;

    const testX = [m0.x + dx, m0.x + dx + m0.width / 2, m0.x + dx + m0.width];
    for (const sx of snapX) {
      for (const tx of testX) {
        if (Math.abs(tx - sx) < thr) {
          ndx += sx - tx;
          activeGuides.push({ axis: 'x', pos: sx });
          break;
        }
      }
      if (activeGuides.some((g) => g.axis === 'x')) break;
    }

    const testY = [m0.y + dy, m0.y + dy + m0.height / 2, m0.y + dy + m0.height];
    for (const sy of snapY) {
      for (const ty of testY) {
        if (Math.abs(ty - sy) < thr) {
          ndy += sy - ty;
          activeGuides.push({ axis: 'y', pos: sy });
          break;
        }
      }
      if (activeGuides.some((g) => g.axis === 'y')) break;
    }

    return { ndx, ndy, activeGuides };
  };

  artboardSvg.addEventListener('pointerdown', (e) => {
    if (activeTool === 'draw' || spacePanning || e.button !== 0) return;
    const target = (e.target as HTMLElement).closest<SVGGElement>('[data-el-id]');
    if (!target) {
      // Marquee box select
      selectedIds = [];
      cropModeElId = null;
      renderAll();
      const start = toCanvasCoords(e.clientX, e.clientY);
      const marq = document.createElement('div');
      marq.className = 'ed-marquee';
      overlayLayer.appendChild(marq);
      const onMove = (me: PointerEvent) => {
        const cur = toCanvasCoords(me.clientX, me.clientY);
        const x = Math.min(start.x, cur.x);
        const y = Math.min(start.y, cur.y);
        const w = Math.abs(cur.x - start.x);
        const h = Math.abs(cur.y - start.y);
        marq.style.left = `${x * zoom}px`;
        marq.style.top = `${y * zoom}px`;
        marq.style.width = `${w * zoom}px`;
        marq.style.height = `${h * zoom}px`;
        selectedIds = currentPage().elements
          .filter((el) => !el.hidden && el.x < x + w && el.x + el.width > x && el.y < y + h && el.y + el.height > y)
          .map((el) => el.id);
      };
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        marq.remove();
        renderAll();
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    const id = target.dataset.elId!;
    const clickedEl = currentPage().elements.find((x) => x.id === id);
    if (!clickedEl) return;

    // Expand group selection if element belongs to a group
    const groupIds = clickedEl.groupId
      ? currentPage().elements.filter((x) => x.groupId === clickedEl.groupId).map((x) => x.id)
      : [id];

    if (e.shiftKey) {
      const hasAll = groupIds.every((gid) => selectedIds.includes(gid));
      selectedIds = hasAll ? selectedIds.filter((x) => !groupIds.includes(x)) : [...new Set([...selectedIds, ...groupIds])];
    } else if (!selectedIds.includes(id)) {
      selectedIds = groupIds;
    }
    renderAll();

    const moving = selectedElements().filter((x) => !x.locked);
    if (!moving.length) return;

    const startPt = toCanvasCoords(e.clientX, e.clientY);
    const origins = moving.map((m) => ({ el: m, x: m.x, y: m.y }));
    let moved = false;

    const onMove = (me: PointerEvent) => {
      const cur = toCanvasCoords(me.clientX, me.clientY);
      const rawDx = cur.x - startPt.x;
      const rawDy = cur.y - startPt.y;
      if (!moved && Math.hypot(rawDx, rawDy) < 2) return;
      if (!moved) {
        pushHistory();
        moved = true;
      }
      const { ndx, ndy, activeGuides } = computeSnapping(origins.map((o) => ({ ...o.el, x: o.x, y: o.y })), rawDx, rawDy);
      guides = activeGuides;
      for (const o of origins) {
        o.el.x = Math.round(o.x + ndx);
        o.el.y = Math.round(o.y + ndy);
      }
      renderCanvas();
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      guides = [];
      if (moved) {
        scheduleSave();
        renderAll();
      } else {
        renderOverlays();
      }
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  // Double-click text to edit directly inline
  artboardSvg.addEventListener('dblclick', (e) => {
    const target = (e.target as HTMLElement).closest<SVGGElement>('[data-el-id]');
    if (!target) return;
    const el = currentPage().elements.find((x) => x.id === target.dataset.elId);
    if (!el || el.type !== 'text' || el.locked) return;
    startInlineTextEdit(el as TextElement);
  });

  const startInlineTextEdit = (te: TextElement) => {
    editingTextId = te.id;
    renderOverlays();
    const editor = document.createElement('div');
    editor.className = 'ed-inline-editor';
    editor.contentEditable = 'true';
    editor.textContent = te.text;
    editor.style.left = `${te.x * zoom}px`;
    editor.style.top = `${te.y * zoom}px`;
    editor.style.minWidth = `${te.width * zoom}px`;
    editor.style.minHeight = `${te.height * zoom}px`;
    editor.style.fontFamily = te.fontFamily;
    editor.style.fontSize = `${te.fontSize * zoom}px`;
    editor.style.fontWeight = String(te.fontWeight);
    editor.style.fontStyle = te.fontStyle;
    editor.style.lineHeight = String(te.lineHeight);
    editor.style.letterSpacing = `${te.letterSpacing * zoom}px`;
    editor.style.textAlign = te.textAlign;
    editor.style.color = te.color;
    overlayLayer.appendChild(editor);
    editor.focus();
    const range = document.createRange();
    range.selectNodeContents(editor);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);

    const commit = () => {
      const next = editor.innerText.replace(/\r/g, '');
      if (next !== te.text) {
        pushHistory();
        te.text = next;
        scheduleSave();
      }
      editingTextId = null;
      editor.remove();
      renderAll();
    };
    editor.addEventListener('blur', commit);
    editor.addEventListener('keydown', (ke) => {
      if (ke.key === 'Escape') {
        editor.blur();
      }
      ke.stopPropagation();
    });
  };

  const startResize = (e: PointerEvent, el: DesignElement, dir: string) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const startPt = toCanvasCoords(e.clientX, e.clientY);
    const orig = { x: el.x, y: el.y, w: el.width, h: el.height, fs: el.type === 'text' ? el.fontSize : 0 };
    const ratio = orig.h > 0 ? orig.w / orig.h : 1;

    const onMove = (me: PointerEvent) => {
      const cur = toCanvasCoords(me.clientX, me.clientY);
      const dx = cur.x - startPt.x;
      const dy = cur.y - startPt.y;
      let nx = orig.x, ny = orig.y, nw = orig.w, nh = orig.h;
      if (dir.includes('e')) nw = Math.max(16, orig.w + dx);
      if (dir.includes('s')) nh = Math.max(12, orig.h + dy);
      if (dir.includes('w')) { nw = Math.max(16, orig.w - dx); nx = orig.x + (orig.w - nw); }
      if (dir.includes('n')) { nh = Math.max(12, orig.h - dy); ny = orig.y + (orig.h - nh); }
      if (me.shiftKey && dir.length === 2) {
        nh = Math.max(12, nw / ratio);
      }
      el.x = Math.round(nx);
      el.y = Math.round(ny);
      el.width = Math.round(nw);
      el.height = Math.round(nh);
      if (el.type === 'text' && dir.length === 2 && orig.w > 0) {
        el.fontSize = Math.max(10, Math.round(orig.fs * (el.width / orig.w)));
      }
      renderCanvas();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      scheduleSave();
      renderAll();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const startRotate = (e: PointerEvent, el: DesignElement) => {
    e.stopPropagation();
    e.preventDefault();
    pushHistory();
    const cx = el.x + el.width / 2;
    const cy = el.y + el.height / 2;
    const onMove = (me: PointerEvent) => {
      const pt = toCanvasCoords(me.clientX, me.clientY);
      let deg = (Math.atan2(pt.y - cy, pt.x - cx) * 180) / Math.PI + 90;
      if (me.shiftKey) deg = Math.round(deg / 15) * 15;
      el.rotation = Math.round(deg);
      renderCanvas();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      scheduleSave();
      renderAll();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // FREEHAND DRAWING
  drawOverlay.addEventListener('pointerdown', (e) => {
    if (activeTool !== 'draw' || e.button !== 0) return;
    if (drawMode === 'eraser') {
      const pt = toCanvasCoords(e.clientX, e.clientY);
      const hit = [...currentPage().elements].reverse().find((el) => el.type === 'path' && pt.x >= el.x && pt.x <= el.x + el.width && pt.y >= el.y && pt.y <= el.y + el.height);
      if (hit) {
        pushHistory();
        currentPage().elements = currentPage().elements.filter((x) => x.id !== hit.id);
        scheduleSave();
        renderAll();
      }
      return;
    }
    const pts: { x: number; y: number }[] = [toCanvasCoords(e.clientX, e.clientY)];
    const temp = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    temp.setAttribute('fill', 'none');
    temp.setAttribute('stroke', drawColor);
    temp.setAttribute('stroke-width', String(drawMode === 'highlighter' ? drawSize * 2.5 : drawSize));
    temp.setAttribute('stroke-linecap', 'round');
    temp.setAttribute('stroke-linejoin', 'round');
    if (drawMode === 'highlighter') temp.setAttribute('opacity', '0.42');
    drawOverlay.appendChild(temp);

    const onMove = (me: PointerEvent) => {
      pts.push(toCanvasCoords(me.clientX, me.clientY));
      temp.setAttribute('d', pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' '));
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      temp.remove();
      if (pts.length < 2) return;
      const minX = Math.min(...pts.map((p) => p.x));
      const minY = Math.min(...pts.map((p) => p.y));
      const maxX = Math.max(...pts.map((p) => p.x));
      const maxY = Math.max(...pts.map((p) => p.y));
      const sw = drawMode === 'highlighter' ? drawSize * 2.5 : drawSize;
      const pad = sw;
      const d = pts
        .map((p, i) => `${i === 0 ? 'M' : 'L'} ${(p.x - minX + pad).toFixed(1)} ${(p.y - minY + pad).toFixed(1)}`)
        .join(' ');
      pushHistory();
      currentPage().elements.push(
        createPathElement(d, minX - pad, minY - pad, maxX - minX + pad * 2, maxY - minY + pad * 2, {
          strokeColor: drawColor,
          strokeWidth: sw,
          highlighter: drawMode === 'highlighter',
        })
      );
      scheduleSave();
      renderAll();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  // PAN & WHEEL ZOOM
  viewport.addEventListener('wheel', (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      setZoom(zoom + (e.deltaY > 0 ? -0.08 : 0.08));
    }
  }, { passive: false });

  viewport.addEventListener('pointerdown', (e) => {
    if (!spacePanning && e.button !== 1) return;
    e.preventDefault();
    viewport.dataset.panning = 'true';
    const sx = e.clientX, sy = e.clientY, sl = viewport.scrollLeft, st = viewport.scrollTop;
    const onMove = (me: PointerEvent) => {
      viewport.scrollLeft = sl - (me.clientX - sx);
      viewport.scrollTop = st - (me.clientY - sy);
    };
    const onUp = () => {
      viewport.dataset.panning = 'false';
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  // FILE UPLOADS (with SVG sanitization + custom font Face registration!)
  const handleFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        showToast(`${file.name} exceeds 15MB limit`, 'error');
        continue;
      }
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (['ttf', 'otf', 'woff', 'woff2'].includes(ext)) {
        const dataUrl = await readAsDataUrl(file);
        const fam = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || 'CustomFont';
        const asset = { id: createId('fnt'), name: file.name, kind: 'font' as const, mimeType: file.type || 'font/woff2', sizeBytes: file.size, dataUrl, fontFamilyName: fam, createdAt: new Date().toISOString(), source: 'upload' as const };
        await saveAsset(asset);
        const loaded = await registerUploadedFont(asset);
        if (loaded && !customFonts.includes(loaded)) customFonts.push(loaded);
        showToast(`Font "${loaded || fam}" added to Typography`, 'success');
        if (activeTool === 'uploads') void renderDrawer();
        renderInspector();
        continue;
      }
      if (file.type === 'image/svg+xml' || ext === 'svg') {
        const raw = await file.text();
        const safe = sanitizeSvgText(raw);
        const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(safe)}`;
        await saveAsset({ id: createId('svg'), name: file.name, kind: 'svg', mimeType: 'image/svg+xml', sizeBytes: file.size, width: 400, height: 400, dataUrl, createdAt: new Date().toISOString(), source: 'upload' });
        addCenteredElement(createImageElement(dataUrl, 400, 400, { name: file.name }));
        showToast(`Added ${file.name}`, 'success');
        continue;
      }
      if (file.type.startsWith('image/')) {
        const dataUrl = await readAsDataUrl(file);
        const img = new Image();
        await new Promise<void>((res) => { img.onload = () => res(); img.onerror = () => res(); img.src = dataUrl; });
        const w = img.naturalWidth || 800;
        const h = img.naturalHeight || 600;
        await saveAsset({ id: createId('img'), name: file.name, kind: 'image', mimeType: file.type, sizeBytes: file.size, width: w, height: h, dataUrl, createdAt: new Date().toISOString(), source: 'upload' });
        addCenteredElement(createImageElement(dataUrl, w, h, { name: file.name }));
        showToast(`Uploaded ${file.name}`, 'success');
      } else {
        showToast(`Unsupported file type: ${file.name}`, 'error');
      }
    }
    if (activeTool === 'uploads') void renderDrawer();
  };

  fileInput.addEventListener('change', () => {
    void handleFiles(fileInput.files);
    fileInput.value = '';
  });

  // Drag-and-drop image upload straight onto stage
  viewport.addEventListener('dragover', (e) => { e.preventDefault(); });
  viewport.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.length) void handleFiles(e.dataTransfer.files);
  });

  // TOOLBAR & PANEL CONTROLS
  const switchTool = (tab: ToolTab) => {
    activeTool = tab;
    root.dataset.drawerCollapsed = 'false';
    if (window.innerWidth <= 1080) root.dataset.mobileDrawer = 'open';
    root.querySelectorAll<HTMLButtonElement>('[data-tool-tab]').forEach((b) =>
      b.setAttribute('aria-selected', String(b.dataset.toolTab === tab))
    );
    void renderDrawer();
    renderCanvas();
  };

  root.querySelectorAll<HTMLButtonElement>('[data-tool-tab]').forEach((b) =>
    b.addEventListener('click', () => switchTool(b.dataset.toolTab as ToolTab))
  );

  $('ed-drawer-close')?.addEventListener('click', () => {
    root.dataset.drawerCollapsed = 'true';
    root.dataset.mobileDrawer = 'closed';
  });

  $('ed-mobile-drawer-btn')?.addEventListener('click', () => {
    const open = root.dataset.mobileDrawer !== 'open';
    root.dataset.mobileDrawer = open ? 'open' : 'closed';
    root.dataset.mobileInspector = 'closed';
  });

  $('ed-mobile-insp-btn')?.addEventListener('click', () => {
    const open = root.dataset.mobileInspector !== 'open';
    root.dataset.mobileInspector = open ? 'open' : 'closed';
    root.dataset.mobileDrawer = 'closed';
  });

  root.querySelectorAll<HTMLButtonElement>('[data-insp-tab]').forEach((b) =>
    b.addEventListener('click', () => {
      inspectorTab = b.dataset.inspTab as 'props' | 'layers';
      root.querySelectorAll<HTMLButtonElement>('[data-insp-tab]').forEach((x) =>
        x.setAttribute('aria-selected', String(x === b))
      );
      renderInspector();
    })
  );

  titleInput.addEventListener('input', () => {
    project.title = titleInput.value.trim() || 'Untitled Design';
    scheduleSave();
  });
  undoBtn.addEventListener('click', undo);
  redoBtn.addEventListener('click', redo);

  // Page management
  $('ed-add-page-btn')?.addEventListener('click', () => {
    pushHistory();
    project.pages.push(createEmptyPage(`${project.kind === 'presentation' ? 'Slide' : 'Page'} ${project.pages.length + 1}`));
    activePageIdx = project.pages.length - 1;
    selectedIds = [];
    scheduleSave();
    renderAll();
  });
  $('ed-dup-page-btn')?.addEventListener('click', () => {
    pushHistory();
    const copy: DesignPage = { ...structuredClone(currentPage()), id: createId('pg'), name: `${currentPage().name} Copy` };
    project.pages.splice(activePageIdx + 1, 0, copy);
    activePageIdx += 1;
    selectedIds = [];
    scheduleSave();
    renderAll();
  });
  $('ed-del-page-btn')?.addEventListener('click', () => {
    if (project.pages.length <= 1) {
      showToast('A design must keep at least one page', 'info');
      return;
    }
    pushHistory();
    project.pages.splice(activePageIdx, 1);
    activePageIdx = Math.max(0, activePageIdx - 1);
    selectedIds = [];
    scheduleSave();
    renderAll();
  });

  // Zoom controls
  $('ed-zoom-in')?.addEventListener('click', () => setZoom(zoom + 0.1));
  $('ed-zoom-out')?.addEventListener('click', () => setZoom(zoom - 0.1));
  zoomRange.addEventListener('input', () => setZoom(Number(zoomRange.value) / 100));
  zoomFitBtn.addEventListener('click', fitZoom);

  // Dialog helpers
  document.querySelectorAll('[data-close-dlg]').forEach((b) =>
    b.addEventListener('click', () => b.closest('dialog')?.close())
  );

  const openResizeDialog = () => {
    const dlg = $<HTMLDialogElement>('ed-resize-dialog')!;
    $<HTMLInputElement>('ed-resize-w')!.value = String(project.width);
    $<HTMLInputElement>('ed-resize-h')!.value = String(project.height);
    dlg.showModal();
  };
  $('ed-resize-btn')?.addEventListener('click', openResizeDialog);
  document.querySelectorAll<HTMLButtonElement>('[data-resize-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      const [w, h] = (b.dataset.resizePreset || '1080x1080').split('x').map(Number);
      $<HTMLInputElement>('ed-resize-w')!.value = String(w);
      $<HTMLInputElement>('ed-resize-h')!.value = String(h);
    })
  );
  $('ed-resize-apply')?.addEventListener('click', () => {
    const nw = Math.max(100, Math.min(6000, Number($<HTMLInputElement>('ed-resize-w')!.value) || project.width));
    const nh = Math.max(100, Math.min(6000, Number($<HTMLInputElement>('ed-resize-h')!.value) || project.height));
    const scale = $<HTMLInputElement>('ed-resize-scale')!.checked;
    pushHistory();
    if (scale && project.width > 0 && project.height > 0) {
      const sx = nw / project.width;
      const sy = nh / project.height;
      const sf = Math.min(sx, sy);
      for (const pg of project.pages) {
        for (const el of pg.elements) {
          el.x = Math.round(el.x * sx);
          el.y = Math.round(el.y * sy);
          el.width = Math.max(8, Math.round(el.width * sx));
          el.height = Math.max(8, Math.round(el.height * sy));
          if (el.type === 'text') el.fontSize = Math.max(8, Math.round(el.fontSize * sf));
        }
      }
    }
    project.width = nw;
    project.height = nh;
    scheduleSave();
    $<HTMLDialogElement>('ed-resize-dialog')?.close();
    fitZoom();
    renderAll();
    showToast(`Resized canvas to ${nw} × ${nh} px`, 'success');
  });

  // Share dialog
  $('ed-share-btn')?.addEventListener('click', () => {
    $<HTMLInputElement>('ed-share-url')!.value = `${window.location.origin}/editor/${project.id}`;
    $<HTMLDialogElement>('ed-share-dialog')?.showModal();
  });
  $('ed-copy-url')?.addEventListener('click', async () => {
    await navigator.clipboard.writeText($<HTMLInputElement>('ed-share-url')!.value);
    showToast('Workspace link copied', 'success', 2000);
  });
  $('ed-share-export-json')?.addEventListener('click', () => {
    exportProjectJson(project);
    showToast('Exported editable JSON backup', 'success');
  });
  $('ed-share-present')?.addEventListener('click', () => {
    saveProject(project);
    window.location.href = `/presentations?id=${project.id}&present=1`;
  });

  // Export dialog
  const expFmt = $<HTMLSelectElement>('ed-export-format')!;
  const expScaleWrap = $('ed-export-scale-wrap')!;
  const expQualWrap = $('ed-export-quality-wrap')!;
  const updateExportUi = () => {
    const f = expFmt.value;
    expScaleWrap.hidden = f === 'svg' || f === 'json';
    expQualWrap.hidden = f !== 'jpeg';
    const sc = Number($<HTMLSelectElement>('ed-export-scale')!.value) || 2;
    $('ed-export-dims')!.textContent =
      f === 'pdf'
        ? `Exports all ${project.pages.length} page(s) into a single real PDF document.`
        : f === 'svg'
        ? `Scalable vector SVG (${project.width}×${project.height} viewBox).`
        : f === 'json'
        ? `Complete structured Zubizi document JSON (${project.pages.length} page(s)).`
        : `Output size: ${Math.round(project.width * sc)} × ${Math.round(project.height * sc)} px`;
  };
  expFmt.addEventListener('change', updateExportUi);
  $('ed-export-scale')?.addEventListener('change', updateExportUi);
  $('ed-download-btn')?.addEventListener('click', () => {
    updateExportUi();
    $<HTMLDialogElement>('ed-export-dialog')?.showModal();
  });
  $('ed-export-run')?.addEventListener('click', async () => {
    const btn = $<HTMLButtonElement>('ed-export-run')!;
    const f = expFmt.value;
    const sc = Number($<HTMLSelectElement>('ed-export-scale')!.value) || 2;
    const q = Number($<HTMLInputElement>('ed-export-quality')!.value) || 0.92;
    btn.disabled = true;
    try {
      if (f === 'png') await exportPagePng(currentPage(), project.width, project.height, project.title, sc);
      else if (f === 'jpeg') await exportPageJpeg(currentPage(), project.width, project.height, project.title, sc, q);
      else if (f === 'svg') exportPageSvg(currentPage(), project.width, project.height, project.title);
      else if (f === 'pdf') await exportProjectPdf(project, Math.min(2, sc));
      else exportProjectJson(project);
      window.dispatchEvent(new Event('zb:design-exported'));
      showToast(`Downloaded ${f.toUpperCase()} export`, 'success');
      $<HTMLDialogElement>('ed-export-dialog')?.close();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed', 'error');
    } finally {
      btn.disabled = false;
    }
  });

  $('ed-shortcuts-btn')?.addEventListener('click', () => $<HTMLDialogElement>('ed-shortcuts-dialog')?.showModal());

  // KEYBOARD SHORTCUTS
  window.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable;
    if (e.code === 'Space' && !typing) {
      spacePanning = true;
      viewport.dataset.panMode = 'true';
    }
    if (typing) return;

    const mod = e.ctrlKey || e.metaKey;
    if (e.key === '?') { $<HTMLDialogElement>('ed-shortcuts-dialog')?.showModal(); return; }
    if (e.key === 'Escape') { selectedIds = []; cropModeElId = null; renderAll(); return; }
    if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); if (e.shiftKey) redo(); else undo(); return; }
    if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); return; }
    if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicateSelection(); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); selectedIds = currentPage().elements.filter((x) => !x.hidden).map((x) => x.id); renderAll(); return; }
    if (mod && e.key.toLowerCase() === 'g') { e.preventDefault(); toggleGroupSelection(); return; }
    if (mod && ['b', 'i', 'u'].includes(e.key.toLowerCase())) {
      const selEl = primarySelected();
      if (selEl && selEl.type === 'text') {
        e.preventDefault();
        pushHistory();
        const te = selEl as TextElement;
        const k = e.key.toLowerCase();
        if (k === 'b') te.fontWeight = te.fontWeight >= 700 ? 400 : 800;
        if (k === 'i') te.fontStyle = te.fontStyle === 'italic' ? 'normal' : 'italic';
        if (k === 'u') te.textDecoration = te.textDecoration === 'underline' ? 'none' : 'underline';
        scheduleSave();
        renderAll();
        return;
      }
    }
    if (mod && e.key.toLowerCase() === 'c') { clipboard = structuredClone(selectedElements()); showToast(`Copied ${clipboard.length} object(s)`, 'info', 1400); return; }
    if (mod && e.key.toLowerCase() === 'v' && clipboard.length) {
      e.preventDefault();
      pushHistory();
      selectedIds = clipboard.map((c) => {
        const copy: DesignElement = { ...structuredClone(c), id: createId(c.type.slice(0, 3)), x: c.x + 24, y: c.y + 24 };
        currentPage().elements.push(copy);
        return copy.id;
      });
      scheduleSave();
      renderAll();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSelection(); return; }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key) && selectedIds.length) {
      e.preventDefault();
      const step = e.shiftKey ? 10 : 1;
      pushHistory();
      selectedElements().filter((x) => !x.locked).forEach((el) => {
        if (e.key === 'ArrowLeft') el.x -= step;
        if (e.key === 'ArrowRight') el.x += step;
        if (e.key === 'ArrowUp') el.y -= step;
        if (e.key === 'ArrowDown') el.y += step;
      });
      scheduleSave();
      renderAll();
    }
    if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); setZoom(zoom + 0.1); }
    if (mod && e.key === '-') { e.preventDefault(); setZoom(zoom - 0.1); }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      spacePanning = false;
      viewport.dataset.panMode = 'false';
      viewport.dataset.panning = 'false';
    }
  });

  window.addEventListener('resize', () => renderOverlays());

  // Initial load of custom fonts + boot render
  void loadAllStoredFonts().then((fams) => {
    customFonts = fams;
    renderInspector();
  });

  renderAll();
  void renderDrawer();
  requestAnimationFrame(() => fitZoom());
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ''));
    r.onerror = () => reject(new Error('File read error'));
    r.readAsDataURL(file);
  });
}
