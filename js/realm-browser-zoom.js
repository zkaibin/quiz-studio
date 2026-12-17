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

// A browser may retain its pinch scale despite the viewport meta. Fit the
// original game rectangle into the visible portion without enlarging the page.
function fitGame() {
  const game=document.querySelector('.realm-game');
  if (!game) return;
  const vv=window.visualViewport;
  game.style.transformOrigin='0 0';
  game.style.transform=vv && isPageZoomed()
    ? `translate(${vv.offsetLeft}px,${vv.offsetTop}px) scale(${1/vv.scale})`
    : '';
}

export function resetLayoutScale({force=false}={}) {
  fitGame();
  if (!isPageZoomed()) return false;
  if (force) {
    ensureViewportMeta(VIEWPORT_RESET_CONTENT);
    window.scrollTo(0,0);
    window.setTimeout(()=>{
      ensureViewportMeta();
      fitGame();
    },60);
  }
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


/**
 * Install page-level zoom + long-press blockers. Returns a dispose() cleanup.
 * Camera pinch/wheel handlers stay in the explorer; this only protects the browser chrome.
 */
export function lockBrowserZoom() {
  ensureViewportMeta();
  resetLayoutScale({ force: true });
  hardenDocumentStyles();

  // Trackpad pinch often arrives as Ctrl+wheel. Keep browser keyboard
  // shortcuts available, including Ctrl/Cmd+0 to restore desktop page zoom.
  const onWheel = e => {
    if ((e.ctrlKey || e.metaKey) && !isEditableTarget(e.target)) e.preventDefault();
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
      fitGame();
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
    fitGame();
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
  window.visualViewport?.addEventListener('resize', onVvChange);
  window.visualViewport?.addEventListener('scroll', onVvChange);
  window.addEventListener('orientationchange', onVvChange);

  // Do not undo Ctrl+Plus / Ctrl+wheel. Only keep iOS callout hardening fresh.
  const timer = setInterval(() => {
    hardenDocumentStyles();
    fitGame();
  }, 1500);

  fitGame();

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
    window.visualViewport?.removeEventListener('resize', onVvChange);
    window.visualViewport?.removeEventListener('scroll', onVvChange);
    window.removeEventListener('orientationchange', onVvChange);
    document.querySelector('.realm-game')?.style.removeProperty('transform');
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
