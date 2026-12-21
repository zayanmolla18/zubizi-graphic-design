export interface SessionMeta {
  userId: string;
  sessionId: string;
  email: string;
  expiresAt: number;
  serverNow: number;
  isDesignWorkspace: boolean;
}

const IDLE_GRACE_MS = 2 * 60 * 1000; // 2 minutes without edits after 48h expiry
const CHECK_INTERVAL_MS = 15 * 1000;
const CHANNEL_NAME = 'zb_auth_session';
const DESIGN_ROUTE_RE = /^\/(editor(\/|$)|presentations(\/|$)|documents(\/|$)|flow(\/|$))/;

function readSessionMeta(): SessionMeta | null {
  const el = document.getElementById('zb-session-meta');
  if (!el) return null;
  const userId = el.dataset.userId || '';
  const sessionId = el.dataset.sessionId || '';
  const email = el.dataset.email || '';
  const expiresAt = Number(el.dataset.expiresAt || 0);
  const serverNow = Number(el.dataset.serverNow || 0);
  const isDesignWorkspace = el.dataset.designWorkspace === 'true';
  if (!userId || !expiresAt) return null;
  return { userId, sessionId, email, expiresAt, serverNow: serverNow || Date.now(), isDesignWorkspace };
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

export function initSessionWatcher(): void {
  const meta = readSessionMeta();
  if (!meta) return;

  const skewMs = meta.serverNow - Date.now();
  const serverNow = () => Date.now() + skewMs;

  let lastActivityAt = Date.now();
  let lastPointerMoveAt = 0;
  let isDirty = false;
  let inGraceMode = false;
  let signingOut = false;
  let exportedDuringGrace = false;
  let expiryTimer: number | null = null;
  let checkTimer: number | null = null;
  let bannerEl: HTMLElement | null = null;
  let statusEl: HTMLElement | null = null;

  let channel: BroadcastChannel | null = null;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.addEventListener('message', (ev) => {
      const data = ev.data as { type?: string; userId?: string; sessionId?: string } | null;
      if (!data || data.type !== 'session-expired-logout') return;
      // Only react if the expired session matches THIS exact account and session
      if (data.userId !== meta.userId || (meta.sessionId && data.sessionId !== meta.sessionId)) return;
      if (meta.isDesignWorkspace && !signingOut && isActivelyDesigning()) {
        enterGraceMode();
      } else if (!signingOut) {
        signingOut = true;
        window.dispatchEvent(new Event('zb:flush-save'));
        window.location.href = '/login?reason=expired';
      }
    });
  } catch {
    channel = null;
  }

  const isActivelyDesigning = () =>
    meta.isDesignWorkspace && (isDirty || Date.now() - lastActivityAt < IDLE_GRACE_MS);

  const flushLocalSave = () => {
    window.dispatchEvent(new Event('zb:flush-save'));
  };

  const payload = JSON.stringify({
    expectedUserId: meta.userId,
    expectedSessionId: meta.sessionId,
    reason: 'expired',
  });

  const sendScopedLogoutBeacon = () => {
    try {
      fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Ignore network teardown errors on tab close
    }
  };

  const signOutThisAccount = async (redirectTarget = '/login?reason=expired') => {
    if (signingOut) return;
    signingOut = true;
    flushLocalSave();
    try {
      channel?.postMessage({
        type: 'session-expired-logout',
        userId: meta.userId,
        sessionId: meta.sessionId,
      });
    } catch {
      // ignore
    }
    try {
      const res = await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: true,
      });
      const json = (await res.json().catch(() => null)) as { skipped?: boolean } | null;
      if (json?.skipped) {
        // Another account is now signed in on this browser; do not force its logout.
        signingOut = false;
        bannerEl?.remove();
        bannerEl = null;
        return;
      }
    } catch {
      // Continue redirect even if offline; server already expires token after 48h.
    }
    window.location.href = redirectTarget;
  };

  const updateGraceStatus = () => {
    if (!statusEl) return;
    if (exportedDuringGrace) {
      statusEl.textContent = 'Export complete — click "Finish & Sign Out" when you are done designing.';
      return;
    }
    if (isDirty) {
      statusEl.textContent = 'Saving your latest changes locally before sign-out.';
      return;
    }
    const idleLeftSec = Math.max(0, Math.ceil((IDLE_GRACE_MS - (Date.now() - lastActivityAt)) / 1000));
    if (idleLeftSec <= 60) {
      statusEl.textContent = `Auto sign-out in ${idleLeftSec}s if idle.`;
    } else {
      statusEl.textContent = `Finish your design — only ${meta.email} will be signed out when you finish, leave, or pause for 2 min.`;
    }
  };

  const enterGraceMode = () => {
    if (inGraceMode) return;
    inGraceMode = true;
    if (!bannerEl) {
      bannerEl = document.createElement('aside');
      bannerEl.id = 'zb-session-grace-banner';
      bannerEl.setAttribute('role', 'status');
      bannerEl.setAttribute('aria-live', 'polite');
      bannerEl.innerHTML = `
        <div class="zb-grace-copy">
          <strong>48-hour session ended</strong>
          <span id="zb-grace-status"></span>
          <small>Local editing &amp; exports stay available until you finish (${escapeHtml(meta.email)}).</small>
        </div>
        <button type="button" id="zb-grace-finish-btn">Finish &amp; Sign Out</button>
      `;
      document.body.appendChild(bannerEl);
      statusEl = bannerEl.querySelector('#zb-grace-status');
      bannerEl.querySelector('#zb-grace-finish-btn')?.addEventListener('click', () => {
        void signOutThisAccount('/login?reason=expired');
      });
    }
    updateGraceStatus();
  };

  const recordActivity = () => {
    lastActivityAt = Date.now();
    if (inGraceMode) updateGraceStatus();
  };

  if (meta.isDesignWorkspace) {
    for (const evt of ['pointerdown', 'keydown', 'input', 'change', 'drop'] as const) {
      window.addEventListener(evt, recordActivity, { passive: true, capture: true });
    }
    window.addEventListener(
      'pointermove',
      () => {
        const now = Date.now();
        if (now - lastPointerMoveAt > 1000) {
          lastPointerMoveAt = now;
          recordActivity();
        }
      },
      { passive: true }
    );
    window.addEventListener('zb:design-activity', recordActivity);
    window.addEventListener('zb:design-dirty', (ev) => {
      const detail = (ev as CustomEvent<{ dirty?: boolean }>).detail;
      isDirty = Boolean(detail?.dirty);
      if (isDirty) lastActivityAt = Date.now();
      if (inGraceMode) updateGraceStatus();
    });
    window.addEventListener('zb:design-exported', () => {
      lastActivityAt = Date.now();
      if (inGraceMode) {
        exportedDuringGrace = true;
        updateGraceStatus();
      }
    });

    // Leaving a designing studio to any non-design route after 48h completes sign-out of ONLY this account.
    document.addEventListener(
      'click',
      (ev) => {
        if (!inGraceMode || signingOut) return;
        const target = (ev.target as HTMLElement | null)?.closest('a[href]') as HTMLAnchorElement | null;
        if (!target) return;
        if (target.target === '_blank' || target.hasAttribute('download')) return;
        let parsed: URL;
        try {
          parsed = new URL(target.href, window.location.href);
        } catch {
          return;
        }
        if (parsed.origin !== window.location.origin) return;
        if (parsed.pathname === '/login' || parsed.pathname === '/signup') return;
        if (DESIGN_ROUTE_RE.test(parsed.pathname)) return;
        ev.preventDefault();
        void signOutThisAccount('/login?reason=expired');
      },
      true
    );

    // Closing the tab/window after 48h signs out only this account/session immediately.
    window.addEventListener('pagehide', () => {
      if (signingOut) return;
      if (inGraceMode || serverNow() >= meta.expiresAt) {
        flushLocalSave();
        sendScopedLogoutBeacon();
      }
    });
  }

  const evaluateSession = () => {
    if (signingOut) return;
    const remainingMs = meta.expiresAt - serverNow();
    if (remainingMs > 0) {
      if (expiryTimer !== null) window.clearTimeout(expiryTimer);
      expiryTimer = window.setTimeout(evaluateSession, Math.min(remainingMs + 250, 2_147_483_000));
      return;
    }

    if (meta.isDesignWorkspace && isActivelyDesigning()) {
      enterGraceMode();
      updateGraceStatus();
      return;
    }

    void signOutThisAccount('/login?reason=expired');
  };

  window.addEventListener('visibilitychange', () => {
    if (!document.hidden) evaluateSession();
  });

  // Start exact timer + periodic wake/idle check
  evaluateSession();
  checkTimer = window.setInterval(() => {
    if (inGraceMode) {
      if (!isDirty && Date.now() - lastActivityAt >= IDLE_GRACE_MS) {
        void signOutThisAccount('/login?reason=expired');
      } else {
        updateGraceStatus();
      }
      return;
    }
    evaluateSession();
  }, CHECK_INTERVAL_MS);

  // Clean up on page unload if browser supports it
  window.addEventListener('unload', () => {
    if (expiryTimer !== null) window.clearTimeout(expiryTimer);
    if (checkTimer !== null) window.clearInterval(checkTimer);
  });
}
