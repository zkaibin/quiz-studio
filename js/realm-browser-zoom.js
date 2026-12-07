// Hard-lock browser page zoom + iOS long-press chrome so only in-game gestures win.

const VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

// Temporary content used to jolt WebKit out of a stuck pinch-zoom.
const VIEWPORT_RESET_CONTENT =
  'width=device-width, initial-scale=1.0, minimum-scale=0.1, maximum-scale=1.0, user-scalable=yes, viewport-fit=cover';

const UI_SAFE_SELECTOR = 'button, a, input, textarea, select, .overlay, .panel, [contenteditable="true"]';

function ensureViewportMeta(content = VIEWPORT_CONTENT) {
  let meta = document.querySelector('meta[name="viewport"]');
  if (!meta) {
    meta = document.createElement('meta');
    meta.name = 'viewport';
    document.head.appendChild(meta);
  }
  if (meta.getAttribute('content') !== content) {
    meta.setAttribute('content', content);
  }
  return meta;
}

function layoutViewportScale() {
  try {
    const vv = window.visualViewport;
    if (vv && Number.isFinite(vv.scale)) return vv.scale;
  } catch {
    /* ignore */
  }
  return 1;
}

function isPageZoomed() {
  return Math.abs(layoutViewportScale() - 1) > 0.02;
}

/**
 * Aggressively unwind Safari/Chrome page zoom so the full UI is reachable again.
 * Combines viewport-meta toggling, scroll reset, and a temporary counter-scale.
 */
export function resetLayoutScale({ force = false } = {}) {
  const root = document.documentElement;
  const body = document.body;
  if (!root || !body) return false;

  const vv = window.visualViewport;
  const scale = layoutViewportScale();
  const zoomed = Math.abs(scale - 1) > 0.02;

  root.style.zoom = '1';
  body.style.zoom = '1';

  if (!zoomed && !force) {
    root.style.transform = '';
    body.style.transform = '';
    root.style.transformOrigin = '';
    ensureViewportMeta();
    return false;
  }

  // 1) Nudge WebKit by briefly allowing then re-locking scale
  ensureViewportMeta(VIEWPORT_RESET_CONTENT);
  try {
    window.scrollTo(0, 0);
    if (vv) {
      // Scroll layout so the visual viewport's top-left aligns
      window.scrollTo(vv.offsetLeft || 0, vv.offsetTop || 0);
      window.scrollTo(0, 0);
    }
  } catch {
    /* ignore */
  }

  // 2) While Safari still reports scale≠1, counter-scale so buttons stay on-screen
  if (Math.abs(scale - 1) > 0.02) {
    const inv = 1 / scale;
    root.style.transformOrigin = '0 0';
    root.style.transform = `scale(${inv})`;
    // Expand hit area so scaled-down layout still fills the visual viewport
    root.style.width = `${scale * 100}%`;
    root.style.height = `${scale * 100}%`;
  } else {
    root.style.transform = '';
    root.style.transformOrigin = '';
    root.style.width = '';
    root.style.height = '';
  }

  // 3) Re-lock viewport after the browser processes the reset content
  window.setTimeout(() => {
    ensureViewportMeta(VIEWPORT_CONTENT);
    const still = Math.abs(layoutViewportScale() - 1) > 0.02;
    if (!still) {
      root.style.transform = '';
      root.style.transformOrigin = '';
      root.style.width = '';
      root.style.height = '';
      body.style.transform = '';
      try { window.scrollTo(0, 0); } catch { /* ignore */ }
    }
  }, 60);

  return true;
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

function ensureZoomResetChip() {
  let chip = document.getElementById('realm-zoom-reset');
  if (chip) return chip;
  chip = document.createElement('button');
  chip.id = 'realm-zoom-reset';
  chip.type = 'button';
  chip.textContent = 'Reset view';
  chip.setAttribute('aria-label', 'Reset browser zoom to full view');
  chip.hidden = true;
  document.body.appendChild(chip);
  chip.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    resetLayoutScale({ force: true });
    // Second pass after WebKit settles
    window.setTimeout(() => resetLayoutScale({ force: true }), 120);
  }, { passive: false });
  return chip;
}

function placeZoomResetChip(chip) {
  if (!chip) return;
  const vv = window.visualViewport;
  const top = (vv?.offsetTop || 0) + 10;
  const left = (vv?.offsetLeft || 0) + 10;
  chip.style.top = `${top}px`;
  chip.style.left = `${left}px`;
  chip.style.right = 'auto';
}

/**
 * Install page-level zoom + long-press blockers. Returns a dispose() cleanup.
 * Camera pinch/wheel handlers stay in the explorer; this only protects the browser chrome.
 */
export function lockBrowserZoom() {
  ensureViewportMeta();
  resetLayoutScale({ force: true });
  hardenDocumentStyles();
  const chip = ensureZoomResetChip();

  const syncChip = () => {
    const zoomed = isPageZoomed()
      || !!document.documentElement.style.transform;
    chip.hidden = !zoomed;
    if (zoomed) placeZoomResetChip(chip);
  };

  const onWheel = (e) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      resetLayoutScale({ force: true });
    }
  };

  const onKey = (e) => {
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.key === '+' || e.key === '-' || e.key === '=' || e.key === '_'
      || e.code === 'Equal' || e.code === 'Minus'
      || e.code === 'NumpadAdd' || e.code === 'NumpadSubtract'
      || e.key === '0') {
      e.preventDefault();
      if (e.key === '0') resetLayoutScale({ force: true });
    }
  };

  // iOS Safari double-tap zoom (never block UI controls)
  let lastTouchEnd = 0;
  let multiTouchActive = false;
  const onTouchEnd = (e) => {
    if (e.touches && e.touches.length === 0 && multiTouchActive) {
      multiTouchActive = false;
      // Pinch just ended — force page zoom back even if camera pinch handled it
      resetLayoutScale({ force: true });
      window.setTimeout(() => resetLayoutScale({ force: true }), 80);
      syncChip();
    }
    if (isUiSafeTarget(e.target)) {
      lastTouchEnd = 0;
      return;
    }
    const now = performance.now();
    if (now - lastTouchEnd < 320) {
      e.preventDefault();
      resetLayoutScale({ force: true });
    }
    lastTouchEnd = now;
  };

  const onGesture = (e) => {
    e.preventDefault();
    resetLayoutScale({ force: true });
  };

  const onMultiTouch = (e) => {
    if (e.touches && e.touches.length > 1) {
      multiTouchActive = true;
      e.preventDefault();
    }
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

  const onVvChange = () => {
    resetLayoutScale();
    syncChip();
  };

  document.addEventListener('gesturestart', onGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', onGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', onGesture, { passive: false, capture: true });
  document.addEventListener('touchstart', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchmove', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchend', onTouchEnd, { passive: false, capture: true });
  document.addEventListener('touchcancel', onTouchEnd, { passive: false, capture: true });
  document.addEventListener('contextmenu', onContextMenu, { capture: true });
  document.addEventListener('selectstart', onSelectStart, { capture: true });
  document.addEventListener('dragstart', onDragStart, { capture: true });
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('keydown', onKey, { capture: true });
  window.visualViewport?.addEventListener('resize', onVvChange);
  window.visualViewport?.addEventListener('scroll', onVvChange);
  window.addEventListener('orientationchange', onVvChange);

  // Poll faster while zoomed so a stuck partial view recovers quickly
  const timer = setInterval(() => {
    ensureViewportMeta();
    hardenDocumentStyles();
    if (isPageZoomed() || document.documentElement.style.transform) {
      resetLayoutScale({ force: true });
    } else {
      resetLayoutScale();
    }
    syncChip();
  }, 500);

  syncChip();

  return function dispose() {
    clearInterval(timer);
    document.removeEventListener('gesturestart', onGesture, { capture: true });
    document.removeEventListener('gesturechange', onGesture, { capture: true });
    document.removeEventListener('gestureend', onGesture, { capture: true });
    document.removeEventListener('touchstart', onMultiTouch, { capture: true });
    document.removeEventListener('touchmove', onMultiTouch, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
    document.removeEventListener('touchcancel', onTouchEnd, { capture: true });
    document.removeEventListener('contextmenu', onContextMenu, { capture: true });
    document.removeEventListener('selectstart', onSelectStart, { capture: true });
    document.removeEventListener('dragstart', onDragStart, { capture: true });
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('keydown', onKey, { capture: true });
    window.visualViewport?.removeEventListener('resize', onVvChange);
    window.visualViewport?.removeEventListener('scroll', onVvChange);
    window.removeEventListener('orientationchange', onVvChange);
    chip.remove();
    document.documentElement.style.transform = '';
    document.documentElement.style.width = '';
    document.documentElement.style.height = '';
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
