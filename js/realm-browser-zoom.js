// Hard-lock browser page zoom so only the in-game camera zooms.

const VIEWPORT_CONTENT =
  'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover';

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

/**
 * Install page-level zoom blockers. Returns a dispose() cleanup.
 * Camera pinch/wheel handlers stay in the explorer; this only protects the browser chrome.
 */
export function lockBrowserZoom() {
  ensureViewportMeta();
  resetLayoutScale();

  const block = (e) => {
    e.preventDefault();
  };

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
    const t = e.target;
    if (t && t.closest && t.closest('button, a, input, textarea, select, .overlay, .panel')) {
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

  const onVvChange = () => resetLayoutScale();

  document.addEventListener('gesturestart', onGesture, { passive: false, capture: true });
  document.addEventListener('gesturechange', onGesture, { passive: false, capture: true });
  document.addEventListener('gestureend', onGesture, { passive: false, capture: true });
  document.addEventListener('touchstart', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchmove', onMultiTouch, { passive: false, capture: true });
  document.addEventListener('touchend', onTouchEnd, { passive: false, capture: true });
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
  window.addEventListener('keydown', onKey, { capture: true });
  window.visualViewport?.addEventListener('resize', onVvChange);
  window.visualViewport?.addEventListener('scroll', onVvChange);

  // Periodically re-assert viewport if the page was somehow scaled.
  const timer = setInterval(() => {
    ensureViewportMeta();
    resetLayoutScale();
  }, 1500);

  // Block browser zoom shortcut via CSS where supported
  try {
    document.documentElement.style.setProperty('touch-action', 'none');
    document.body.style.setProperty('touch-action', 'none');
  } catch {
    /* ignore */
  }

  return function dispose() {
    clearInterval(timer);
    document.removeEventListener('gesturestart', onGesture, { capture: true });
    document.removeEventListener('gesturechange', onGesture, { capture: true });
    document.removeEventListener('gestureend', onGesture, { capture: true });
    document.removeEventListener('touchstart', onMultiTouch, { capture: true });
    document.removeEventListener('touchmove', onMultiTouch, { capture: true });
    document.removeEventListener('touchend', onTouchEnd, { capture: true });
    window.removeEventListener('wheel', onWheel, { capture: true });
    window.removeEventListener('keydown', onKey, { capture: true });
    window.visualViewport?.removeEventListener('resize', onVvChange);
    window.visualViewport?.removeEventListener('scroll', onVvChange);
  };
}
