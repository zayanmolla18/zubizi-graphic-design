import type { DesignProject } from '../../types/design';
import { renderPageToSvgString } from '../../lib/editor/defaults';
import {
  deleteProjectPermanently,
  duplicateProject,
  renameProject,
  setProjectTrashed,
  toggleFavoriteProject,
} from '../../lib/storage/localStore';
import { exportProjectJson } from '../../lib/export/canvasExporter';
import { formatRelativeDate, showToast } from './ui';

const esc = (s: string) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const projectHref = (p: DesignProject) =>
  p.kind === 'document' ? `/documents?id=${p.id}` : p.kind === 'presentation' ? `/presentations?id=${p.id}` : `/editor/${p.id}`;

let activeMenuEl: HTMLElement | null = null;
let activeTriggerBtn: HTMLButtonElement | null = null;
let globalBound = false;

function closeActiveMenu(): void {
  if (activeMenuEl) {
    activeMenuEl.remove();
    activeMenuEl = null;
  }
  if (activeTriggerBtn) {
    activeTriggerBtn.setAttribute('aria-expanded', 'false');
    activeTriggerBtn = null;
  }
}

function ensureDialogs(): { renameDlg: HTMLDialogElement; deleteDlg: HTMLDialogElement } {
  let renameDlg = document.getElementById('zb-rename-project-dlg') as HTMLDialogElement | null;
  if (!renameDlg) {
    renameDlg = document.createElement('dialog');
    renameDlg.id = 'zb-rename-project-dlg';
    renameDlg.className = 'zb-dialog';
    renameDlg.setAttribute('aria-labelledby', 'zb-rename-dlg-title');
    renameDlg.innerHTML = `
      <div class="zb-dialog-head">
        <h1 id="zb-rename-dlg-title">Rename project</h1>
        <button type="button" class="btn btn-ghost btn-icon" data-zb-cancel aria-label="Close">×</button>
      </div>
      <form id="zb-rename-form">
        <div class="zb-dialog-body">
          <div class="field">
            <label class="field-label" for="zb-rename-input">Project title</label>
            <input type="text" id="zb-rename-input" class="input" maxlength="120" required autofocus />
          </div>
        </div>
        <div class="zb-dialog-foot">
          <button type="button" class="btn btn-secondary" data-zb-cancel>Cancel</button>
          <button type="submit" class="btn btn-primary">Save Name</button>
        </div>
      </form>
    `;
    document.body.appendChild(renameDlg);
    renameDlg.querySelectorAll('[data-zb-cancel]').forEach((b) =>
      b.addEventListener('click', () => renameDlg?.close())
    );
  }

  let deleteDlg = document.getElementById('zb-delete-project-dlg') as HTMLDialogElement | null;
  if (!deleteDlg) {
    deleteDlg = document.createElement('dialog');
    deleteDlg.id = 'zb-delete-project-dlg';
    deleteDlg.className = 'zb-dialog';
    deleteDlg.setAttribute('aria-labelledby', 'zb-del-dlg-title');
    deleteDlg.innerHTML = `
      <div class="zb-dialog-head">
        <h1 id="zb-del-dlg-title">Delete project permanently?</h1>
      </div>
      <div class="zb-dialog-body">
        <p class="secondary" id="zb-del-dlg-msg">This action cannot be undone. You can also choose Move to Trash to keep a recoverable copy.</p>
      </div>
      <div class="zb-dialog-foot">
        <form method="dialog" style="display:flex;gap:0.5rem;">
          <button value="cancel" class="btn btn-secondary" autofocus>Cancel</button>
          <button value="delete" class="btn btn-danger">Delete Permanently</button>
        </form>
      </div>
    `;
    document.body.appendChild(deleteDlg);
  }

  return { renameDlg, deleteDlg };
}

function openProjectMenu(btn: HTMLButtonElement, project: DesignProject, onChange: () => void): void {
  if (activeTriggerBtn === btn) {
    closeActiveMenu();
    return;
  }
  closeActiveMenu();

  if (!globalBound) {
    globalBound = true;
    document.addEventListener('click', (e) => {
      if (activeMenuEl && !activeMenuEl.contains(e.target as Node) && activeTriggerBtn !== e.target && !activeTriggerBtn?.contains(e.target as Node)) {
        closeActiveMenu();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeActiveMenu();
    });
    window.addEventListener('scroll', closeActiveMenu, true);
    window.addEventListener('resize', closeActiveMenu);
  }

  const menu = document.createElement('div');
  menu.className = 'project-dropdown';
  menu.setAttribute('role', 'menu');
  menu.innerHTML = `
    <a href="${projectHref(project)}" class="project-dropdown-item" role="menuitem">↗ Open project</a>
    <button type="button" class="project-dropdown-item" role="menuitem" data-act="rename">✎ Rename project</button>
    <button type="button" class="project-dropdown-item" role="menuitem" data-act="dup">⧉ Duplicate</button>
    <button type="button" class="project-dropdown-item" role="menuitem" data-act="fav">${project.favorite ? '★ Remove favorite' : '☆ Add to favorites'}</button>
    <button type="button" class="project-dropdown-item" role="menuitem" data-act="json">↓ Export JSON</button>
    <div class="project-dropdown-sep" role="separator"></div>
    <button type="button" class="project-dropdown-item" role="menuitem" data-act="trash">🗑 Move to Trash</button>
    <button type="button" class="project-dropdown-item is-danger" role="menuitem" data-act="delete">✕ Delete permanently</button>
  `;

  document.body.appendChild(menu);
  const r = btn.getBoundingClientRect();
  const mw = menu.offsetWidth || 200;
  const mh = menu.offsetHeight || 260;
  const left = Math.max(8, Math.min(r.right - mw, window.innerWidth - mw - 8));
  const top = r.bottom + mh + 8 > window.innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  btn.setAttribute('aria-expanded', 'true');
  activeMenuEl = menu;
  activeTriggerBtn = btn;

  menu.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((item) => {
    item.addEventListener('click', () => {
      const act = item.dataset.act;
      closeActiveMenu();

      if (act === 'rename') {
        const { renameDlg } = ensureDialogs();
        const input = renameDlg.querySelector<HTMLInputElement>('#zb-rename-input')!;
        const form = renameDlg.querySelector<HTMLFormElement>('#zb-rename-form')!;
        input.value = project.title;
        form.onsubmit = (e) => {
          e.preventDefault();
          const res = renameProject(project.id, input.value);
          if (res) {
            showToast(`Renamed to "${res.title}"`, 'success');
            onChange();
          }
          renameDlg.close();
        };
        renameDlg.showModal();
        setTimeout(() => { input.focus(); input.select(); }, 20);
      } else if (act === 'dup') {
        duplicateProject(project.id);
        showToast('Project duplicated', 'success');
        onChange();
      } else if (act === 'fav') {
        const nowFav = toggleFavoriteProject(project.id);
        showToast(nowFav ? 'Added to favorites' : 'Removed from favorites', 'info', 1800);
        onChange();
      } else if (act === 'json') {
        exportProjectJson(project);
        showToast('Exported project JSON', 'success');
      } else if (act === 'trash') {
        setProjectTrashed(project.id, true);
        showToast('Moved to Trash', 'info');
        onChange();
      } else if (act === 'delete') {
        const { deleteDlg } = ensureDialogs();
        deleteDlg.querySelector('#zb-del-dlg-msg')!.textContent = `"${project.title}" will be permanently deleted from this browser and cannot be recovered.`;
        deleteDlg.onclose = () => {
          if (deleteDlg.returnValue === 'delete') {
            deleteProjectPermanently(project.id);
            showToast('Project deleted permanently', 'info');
            onChange();
          }
          deleteDlg.returnValue = '';
        };
        deleteDlg.showModal();
      }
    });
  });
}

export function renderProjectCards(
  host: HTMLElement,
  projects: DesignProject[],
  emptyHtml: string,
  onChange: () => void
): void {
  closeActiveMenu();
  if (!projects.length) {
    host.innerHTML = emptyHtml;
    return;
  }

  host.innerHTML = projects
    .map((p) => {
      const href = projectHref(p);
      const svg = p.pages?.[0]
        ? renderPageToSvgString(p.pages[0], p.width, p.height).replace('<svg ', '<svg class="zb-mini-svg" ')
        : '';
      return `<article class="project-card" data-search-text="${esc((p.title + ' ' + p.category).toLowerCase())}">
        ${p.favorite ? `<span class="project-fav-badge" aria-label="Favorite">★ Favorite</span>` : ''}
        <button type="button" class="project-menu-btn" data-prj-menu="${esc(p.id)}" aria-label="More options for ${esc(p.title)}" aria-haspopup="menu" aria-expanded="false">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="12" cy="5" r="2.2"/><circle cx="12" cy="12" r="2.2"/><circle cx="12" cy="19" r="2.2"/>
          </svg>
        </button>
        <a href="${href}" class="card-thumb"><div>${svg}</div></a>
        <div class="card-meta">
          <div class="card-meta-row">
            <a href="${href}" class="card-title">${esc(p.title)}</a>
            <span class="badge badge-neutral" style="font-size:0.66rem;">${esc(p.kind)}</span>
          </div>
          <div class="card-sub">${p.width} × ${p.height} · Edited ${formatRelativeDate(p.updatedAt)}</div>
        </div>
      </article>`;
    })
    .join('');

  host.querySelectorAll<HTMLButtonElement>('[data-prj-menu]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const prj = projects.find((x) => x.id === btn.dataset.prjMenu);
      if (prj) openProjectMenu(btn, prj, onChange);
    });
  });
}
