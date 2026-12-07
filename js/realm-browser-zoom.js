// Hard-lock browser page zoom + iOS long-press chrome so only in-game gestures win.

const VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

const UI_SAFE_SELECTOR = 'button, a, input, textarea, select, .overlay, .panel, [contenteditable="true"]';

function ensureViewportMeta() {
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== VIEWPORT_CONTENT) {
    meta.setAttribute('content', VIEWPORT_CONTENT);
  }
}

function resetLayoutScale() {
  const root = document.documentElement;
  const body = document.body;
  if (!root || !body) return;
  root.style.zoom = '1';
  body.style.zoom = '1';
  root.style.transform = '';
  body.style.transform = '';
  // If Safari left the visual viewport scaled, nudge layout back via scroll.
  try {
    const vv = window.visualViewport;
    if (vv && Math.abs(vv.scale - 1) > 0.01) {
      window.scrollTo(0, 0);
      // Re-assert viewport meta — some WebKits ignore the first pass after gesture zoom.
      ensureViewportMeta();
    }
  } catch {
    /* ignore */
  }
}

function isEditableTarget(t) {
  return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]'));
}

function isUiSafeTarget(t) {
  return !!(t && t.closest && t.closest(UI_SAFE_SELECTOR));
}

function hardenDocumentStyles() {
  const root = document.documentElement;
  const body = document.body;
  for (const el of [root, body]) {
    if (!el) continue;
    el.style.setProperty('touch-action', 'none');
    el.style.setProperty('-webkit-user-select', 'none');
    el.style.setProperty('user-select', 'none');
    el.style.setProperty('-webkit-touch-callout', 'none');
    el.style.setProperty('-webkit-user-drag', 'none');
  }
}

/**
 * Install page-level zoom + long-press blockers. Returns a dispose() cleanup.
 * Camera pinch/wheel handlers stay in the explorer; this only protects the browser chrome.
 */
export function lockBrowserZoom() {
  ensureViewportMeta();
  resetLayoutScale();
  hardenDocumentStyles();

  const onWheel = (e) => {
    if (e.ctrlKey || e.metaKey) e.preventDefault();
  };

  const onKey = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '_'
      || e.code === 'Equal' || e.code === 'Minus'
      || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract'
      || e.key === '0') {
      e.preventDefault();
    }
  };

  // iOS Safari double-tap zoom (never block UI controls)
  let lastTouchEnd = 0;
  const onTouchEnd = (e) => {
    if (isUiSafeTarget(e.target)) {
      lastTouchEnd = 0;
      return;
    }
    const now = performance.now();
    if (now - lastTouchEnd < 320) e.preventDefault();
    lastTouchEnd = now;
  };

  const onGesture = (e) => {
    e.preventDefault();
  };

  const onMultiTouch = (e) => {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  };

  // Block iOS callout / text selection / Save Image on the play surface.
  const onContextMenu = (e) => {
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  };
  const onSelectStart = (e) => {
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  };
  const onDragStart = (e) => {
    if (isEditableTarget(e.target)) return;
    e.preventDefault();
  };

  const onVvChange = () => resetLayoutScale();

  document.addEventListener('gesturestart', onGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', onGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', onGesture, { passive: false, capture: true });
  document.addEventListener('touchstart', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchmove', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchend', onTouchEnd, { passive: false, capture: true });
  document.addEventListener('contextmenu', onContextMenu, { capture: true });
  document.addEventListener('selectstart', onSelectStart, { capture: true });
  document.addEventListener('dragstart', onDragStart, { capture: true });
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('keydown', onKey, { capture: true });
  window.visualViewport?.addEventListener('resize', onVvChange);
  window.visualViewport?.addEventListener('scroll', onVvChange);

  // Periodically re-assert viewport if the page was somehow scaled.
  const timer = setInterval(() => {
    ensureViewportMeta();
    resetLayoutScale();
    hardenDocumentStyles();
  }, 1500);

  return function dispose() {
    clearInterval(timer);
    document.removeEventListener('gesturestart', onGesture, { capture: true });
    document.removeEventListener('gesturechange', onGesture, { capture: true });
    document.removeEventListener('gestureend', onGesture, { capture: true });
    document.removeEventListener('touchstart', onMultiTouch, { capture: true });
    document.removeEventListener('touchmove', onMultiTouch, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
    document.removeEventListener('contextmenu', onContextMenu, { capture: true });
    document.removeEventListener('selectstart', onSelectStart, { capture: true });
    document.removeEventListener('dragstart', onDragStart, { capture: true });
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('keydown', onKey, { capture: true });
    window.visualViewport?.removeEventListener('resize', onVvChange);
    window.visualViewport?.removeEventListener('scroll', onVvChange);
  };
}

/** Apply iOS long-press / drag hardening to a canvas or play surface element. */
export function hardenPlaySurface(el) {
  if (!el) return;
  el.style.touchAction = 'none';
  el.style.webkitTouchCallout = 'none';
  el.style.webkitUserSelect = 'none';
  el.style.userSelect = 'none';
  el.style.webkitUserDrag = 'none';
  try { el.draggable = false; } catch { /* ignore */ }
}
