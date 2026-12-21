export function showToast(message: string, tone: 'info' | 'success' | 'error' = 'info', duration = 3200): void {
  let region = document.getElementById('zb-toast-region');
  if (!region) {
    region = document.createElement('div');
    region.id = 'zb-toast-region';
    region.className = 'zb-toast-region';
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'false');
    document.body.appendChild(region);
  }
  const toast = document.createElement('div');
  toast.className = 'zb-toast';
  toast.dataset.tone = tone;
  toast.textContent = message;
  region.appendChild(toast);
  window.setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transition = 'opacity 180ms ease';
    window.setTimeout(() => toast.remove(), 200);
  }, duration);
}

export function initThemeToggle(btn: HTMLElement | null): void {
  if (!btn) return;
  const meta = document.querySelector('meta[name="color-scheme"]');
  const mq = window.matchMedia('(prefers-color-scheme: dark)');

  const getCurrentRendered = (): 'light' | 'dark' => {
    const stored = (() => {
      try { return localStorage.getItem('color-scheme'); } catch { return null; }
    })();
    if (stored === 'light' || stored === 'dark') return stored;
    return mq.matches ? 'dark' : 'light';
  };

  btn.addEventListener('click', () => {
    const rendered = getCurrentRendered();
    const target = rendered === 'dark' ? 'light' : 'dark';
    const sys = mq.matches ? 'dark' : 'light';
    try {
      if (target === sys) {
        localStorage.removeItem('color-scheme');
        if (meta) meta.setAttribute('content', 'light dark');
      } else {
        localStorage.setItem('color-scheme', target);
        if (meta) meta.setAttribute('content', target);
      }
    } catch {
      if (meta) meta.setAttribute('content', target);
    }
    showToast(`Switched to ${target} appearance`, 'info', 1800);
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme' && meta) {
      meta.setAttribute('content', e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : 'light dark');
    }
  });
}

// Fallback light-dismiss helper for browsers lacking dialog.closedBy
export function initDialogFallbacks(): void {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (e: PointerEvent, dlg: HTMLDialogElement) => {
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  document.querySelectorAll<HTMLDialogElement>('dialog[closedby="any"]').forEach((dlg) => {
    let downOutside = false;
    dlg.addEventListener('pointerdown', (e) => { downOutside = isOutside(e, dlg); });
    dlg.addEventListener('pointerup', (e) => { if (downOutside && isOutside(e, dlg)) dlg.close(); });
  });
}

export async function fetchProviderStatus() {
  try {
    const res = await fetch('/api/providers', { cache: 'no-store' });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export function formatRelativeDate(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diff / 60000);
  if (min < 1) return 'Just now';
  if (min < 60) return `${min}m ago`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h ago`;
  const days = Math.floor(hr / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}
