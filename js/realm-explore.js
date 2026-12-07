// Third-person explore — walk, run, hold-to-fly, pinch zoom, hold-to-steer.
import * as THREE from './vendor/three/three.module.min.js';
import { hardenPlaySurface } from './realm-browser-zoom.js';

const WALK_SPEED = 8.5;
const RUN_SPEED = 17.5;
const FLY_SPEED = 32;
const FLY_BOOST = 52;
const ACCEL = 42;
const DECEL = 40;
const FLY_ACCEL = 22;
const TURN_SMOOTH = 16;
const JUMP_V = 11.5;
const GRAVITY = 26;
const HOLD_FLY_MS = 260;
const FLY_ENTRY_ALT = 12;
const FLY_FOV = 68;
const BASE_FOV = 54;
// Continuous Apple-style zoom: lower scale = closer camera (pinch-out zooms in)
const ZOOM_MIN = 0.52;
const ZOOM_MAX = 2.35;
const BASE_DIST = 6.0;
const BASE_HEIGHT = 2.35;
const BASE_LOOK_Y = 1.15;
const FLY_CAM_DIST = 34;
const FLY_CAM_HEIGHT = 22;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createExplorer({ camera, playerRoot, world, character = null }) {
  let activeCharacter = character;
  const keys = Object.create(null);
  const input = {
    x: 0, z: 0, sprint: false, jump: false, jumpPressed: false,
    interact: false, interactPressed: false, fly: false, flyToggled: false,
    jumpHeld: false, zoomChanged: false, zoomLabel: 'close',
    steerStarted: false, steerActive: false
  };
  let yaw = 0;
  let interactLatch = false;
  let interactQueued = false;
  let flying = false;
  let wasFlying = false;

  let jumpHeld = false;
  let jumpHoldStart = 0;
  let jumpPressConsumed = false;
  let jumpTapQueued = false;
  let descendHeld = false;
  let jumpBtnEl = null;
  let descendBtnEl = null;

  const vel = new THREE.Vector3();
  let airVy = 0;
  let airborne = false;
  let orbitDrag = null;
  let zoomScale = 0.78; // slightly close default
  let zoomLabelEl = null;
  let pinchStartDist = 0;
  let pinchStartZoom = zoomScale;
  let stridePhase = 0;
  const activePointers = new Map();
  let gesturePinned = false;
  let navMarker = null;
  let navSurfaceEl = null;
  let steerStartedPending = false;
  const holdSteer = {
    active: false,
    id: null,
    source: 'screen', // 'screen' | 'map'
    wx: 0,
    wz: 0,
    strength: 1,
    sprint: false,
    aimX: 0,
    aimZ: 0,
    hasAim: false,
    lastX: 0,
    lastY: 0
  };
  const raycaster = new THREE.Raycaster();
  const groundHit = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  const tmpV = new THREE.Vector3();
  const tmpV2 = new THREE.Vector3();
  function zoomLabelFor(scale) {
    if (scale < 0.85) return 'close';
    if (scale < 1.35) return 'mid';
    return 'far';
  }

  function applyZoomScale(scale, { toastChange = false } = {}) {
    const next = clamp(scale, ZOOM_MIN, ZOOM_MAX);
    const prevLabel = zoomLabelFor(zoomScale);
    zoomScale = next;
    const label = zoomLabelFor(zoomScale);
    if (zoomLabelEl) zoomLabelEl.textContent = label;
    input.zoomLabel = label;
    if (toastChange && label !== prevLabel) input.zoomChanged = true;
    return { scale: zoomScale, label, dist: BASE_DIST * zoomScale, height: BASE_HEIGHT * zoomScale, lookY: BASE_LOOK_Y };
  }

  function currentZoom() {
    return {
      scale: zoomScale,
      label: zoomLabelFor(zoomScale),
      dist: BASE_DIST * zoomScale,
      height: BASE_HEIGHT * Math.sqrt(zoomScale),
      lookY: BASE_LOOK_Y,
      fov: BASE_FOV + (zoomScale - 1) * 4
    };
  }

  function zoomIn(step = 0.18) { return applyZoomScale(zoomScale - step, { toastChange: true }); }
  function zoomOut(step = 0.18) { return applyZoomScale(zoomScale + step, { toastChange: true }); }
  function cycleZoom() {
    if (zoomScale < 0.9) return applyZoomScale(1.15, { toastChange: true });
    if (zoomScale < 1.5) return applyZoomScale(2.0, { toastChange: true });
    return applyZoomScale(0.7, { toastChange: true });
  }

  function onKey(e, down) {
    keys[e.code] = down;
    if (down && e.code === 'KeyE') interactQueued = true;

    if (e.code === 'Space') {
      if (down) {
        if (!jumpHeld) {
          jumpHeld = true;
          jumpHoldStart = performance.now();
          jumpPressConsumed = false;
        }
      } else if (jumpHeld) {
        const heldFor = performance.now() - jumpHoldStart;
        const wasFlying = flying;
        jumpHeld = false;
        jumpHoldStart = 0;
        if (wasFlying) {
          // Release while flying → drop to ground
          exitFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
          input.flyToggled = true;
        } else if (!jumpPressConsumed && heldFor < HOLD_FLY_MS) {
          jumpTapQueued = true;
        }
      }
      e.preventDefault();
    }
    if (e.code === 'KeyC' && down && !flying) jumpTapQueued = true;

    if (down && (e.code === 'Equal' || e.key === '=' || e.code === 'NumpadAdd' || e.code === 'BracketRight')) {
      zoomIn();
      e.preventDefault();
    }
    if (down && (e.code === 'Minus' || e.key === '-' || e.code === 'NumpadSubtract' || e.code === 'BracketLeft')) {
      zoomOut();
      e.preventDefault();
    }
    if (down && e.code === 'KeyV') {
      cycleZoom();
      e.preventDefault();
    }

    if ([
      'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyV',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'KeyQ', 'KeyE', 'KeyC', 'KeyR', 'ControlLeft', 'ControlRight',
      'Minus', 'Equal', 'BracketLeft', 'BracketRight', 'NumpadAdd', 'NumpadSubtract'
    ].includes(e.code)) {
      e.preventDefault();
    }
  }

  const onKeyDown = (e) => onKey(e, true);
  const onKeyUp = (e) => onKey(e, false);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function isUiTarget(t) {
    return !!(t && t.closest && t.closest(
      'button, a, input, .touch-controls, .explore-hud, .realm-minimap, .hud-actions, .overlay, .zoom-controls, .waypoint-hud'
    ));
  }

  function ensureNavMarker() {
    if (navMarker) return navMarker;
    const g = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.2, 1.9, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    g.add(ring);
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(1.15, 28),
      new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false })
    );
    disc.rotation.x = -Math.PI / 2;
    disc.position.y = 0.02;
    g.add(disc);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.35, 5.5, 12),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55, depthWrite: false })
    );
    beam.position.y = 2.75;
    g.add(beam);
    g.visible = false;
    const parent = playerRoot.parent;
    if (parent) parent.add(g);
    else playerRoot.add(g);
    navMarker = g;
    return g;
  }

  function showSteerMarker(x, z) {
    const marker = ensureNavMarker();
    const clamped = world.clampToWorld(x, z);
    const gy = world.sampleHeight(clamped.x, clamped.z);
    marker.position.set(clamped.x, gy + 0.05, clamped.z);
    marker.visible = true;
    holdSteer.aimX = clamped.x;
    holdSteer.aimZ = clamped.z;
  }

  function hideSteerMarker() {
    if (navMarker) navMarker.visible = false;
  }

  function screenToGround(clientX, clientY) {
    const canvas = navSurfaceEl
      || document.querySelector('#realm-scene canvas')
      || document.getElementById('realm-scene');
    if (!canvas?.getBoundingClientRect) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return null;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const planeY = playerRoot.position.y;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    if (!raycaster.ray.intersectPlane(plane, groundHit)) {
      const dir = raycaster.ray.direction;
      if (Math.abs(dir.y) < 1e-4) return null;
      const t = (planeY - raycaster.ray.origin.y) / dir.y;
      if (!(t > 0)) return null;
      groundHit.copy(raycaster.ray.origin).addScaledVector(dir, t);
    }
    const clamped = world.clampToWorld(groundHit.x, groundHit.z);
    return { x: clamped.x, z: clamped.z, y: world.sampleHeight(clamped.x, clamped.z) };
  }

  /** Screen-space fallback: point relative to avatar on screen → camera-horizontal direction. */
  function screenSteerDirection(clientX, clientY) {
    const canvas = navSurfaceEl
      || document.querySelector('#realm-scene canvas')
      || document.getElementById('realm-scene');
    if (!canvas?.getBoundingClientRect) return null;
    const rect = canvas.getBoundingClientRect();
    tmpV.set(playerRoot.position.x, playerRoot.position.y + 1.1, playerRoot.position.z);
    tmpV.project(camera);
    const ax = (tmpV.x * 0.5 + 0.5) * rect.width + rect.left;
    const ay = (-tmpV.y * 0.5 + 0.5) * rect.height + rect.top;
    let sx = clientX - ax;
    let sy = clientY - ay;
    const len = Math.hypot(sx, sy);
    if (len < 10) return null;
    sx /= len;
    sy /= len;
    // Camera horizontal basis
    camera.getWorldDirection(tmpV);
    tmpV.y = 0;
    if (tmpV.lengthSq() < 1e-6) tmpV.set(0, 0, -1);
    else tmpV.normalize();
    tmpV2.set(tmpV.z, 0, -tmpV.x); // right = cross(up, forward) roughly
    // Screen +x → right, screen -y (up) → forward
    const wx = tmpV2.x * sx + tmpV.x * (-sy);
    const wz = tmpV2.z * sx + tmpV.z * (-sy);
    const wlen = Math.hypot(wx, wz) || 1;
    return { wx: wx / wlen, wz: wz / wlen, strength: clamp(len / 90, 0.55, 1), sprint: len > 140 };
  }

  function applySteerDirection(wx, wz, strength = 1, sprint = false, aimX = null, aimZ = null) {
    holdSteer.wx = wx;
    holdSteer.wz = wz;
    holdSteer.strength = strength;
    holdSteer.sprint = sprint;
    if (aimX != null && aimZ != null) {
      holdSteer.hasAim = true;
      showSteerMarker(aimX, aimZ);
    } else {
      holdSteer.hasAim = false;
      hideSteerMarker();
    }
  }

  function updateHoldSteerFromScreen(clientX, clientY) {
    holdSteer.lastX = clientX;
    holdSteer.lastY = clientY;
    const hit = screenToGround(clientX, clientY);
    if (hit) {
      const dx = hit.x - playerRoot.position.x;
      const dz = hit.z - playerRoot.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist >= 0.6) {
        applySteerDirection(dx / dist, dz / dist, clamp(dist / 10, 0.5, 1), dist > 22, hit.x, hit.z);
        return true;
      }
    }
    const fallback = screenSteerDirection(clientX, clientY);
    if (!fallback) return false;
    applySteerDirection(fallback.wx, fallback.wz, fallback.strength, fallback.sprint);
    return true;
  }

  function beginPointSteer(x, z, { pointerId = null, announce = true, source = 'map' } = {}) {
    const clamped = world.clampToWorld(x, z);
    const dx = clamped.x - playerRoot.position.x;
    const dz = clamped.z - playerRoot.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    holdSteer.active = true;
    holdSteer.id = pointerId;
    holdSteer.source = source;
    applySteerDirection(dx / dist, dz / dist, clamp(dist / 10, 0.5, 1), dist > 22, clamped.x, clamped.z);
    if (announce) steerStartedPending = true;
  }

  function updatePointSteer(x, z) {
    if (!holdSteer.active) return;
    const clamped = world.clampToWorld(x, z);
    const dx = clamped.x - playerRoot.position.x;
    const dz = clamped.z - playerRoot.position.z;
    const dist = Math.hypot(dx, dz) || 1;
    applySteerDirection(dx / dist, dz / dist, clamp(dist / 10, 0.5, 1), dist > 22, clamped.x, clamped.z);
  }

  function endPointSteer(pointerId = null) {
    if (pointerId != null && holdSteer.id != null && holdSteer.id !== pointerId) return;
    holdSteer.active = false;
    holdSteer.id = null;
    holdSteer.source = 'screen';
    holdSteer.wx = 0;
    holdSteer.wz = 0;
    holdSteer.strength = 1;
    holdSteer.sprint = false;
    holdSteer.hasAim = false;
    hideSteerMarker();
  }

  function isHoldSteering() { return !!holdSteer.active; }

  // Camera pinch (page zoom is blocked separately in realm-browser-zoom.js)
  function onGesture(e) {
    e.preventDefault();
    if (e.type === 'gesturestart') {
      gesturePinned = true;
      pinchStartZoom = zoomScale;
    } else if (e.type === 'gesturechange' && gesturePinned) {
      applyZoomScale(pinchStartZoom / Math.max(0.2, e.scale));
    } else if (e.type === 'gestureend') {
      gesturePinned = false;
    }
  }
  document.addEventListener('gesturestart', onGesture, { passive: false });
  document.addEventListener('gesturechange', onGesture, { passive: false });
  document.addEventListener('gestureend', onGesture, { passive: false });

  function onPointerDown(e) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    if (activePointers.size === 2) {
      endPointSteer();
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchStartZoom = zoomScale;
      e.preventDefault();
      return;
    }
    if (e.pointerType === 'mouse' && e.button === 2) {
      orbitDrag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      e.preventDefault();
      return;
    }
  }
  function onPointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    }
    if (
      holdSteer.active
      && holdSteer.source === 'screen'
      && holdSteer.id === e.pointerId
      && activePointers.size < 2
    ) {
      updateHoldSteerFromScreen(e.clientX, e.clientY);
    }
    if (activePointers.size >= 2 && pinchStartDist > 0) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const ratio = dist / pinchStartDist;
      applyZoomScale(pinchStartZoom / Math.max(0.2, ratio));
      e.preventDefault();
      endPointSteer();
    }
    if (!orbitDrag || e.pointerId !== orbitDrag.id) return;
    const dx = e.clientX - orbitDrag.x;
    orbitDrag.x = e.clientX;
    orbitDrag.y = e.clientY;
    yaw -= dx * 0.005;
  }
  function onPointerUp(e) {
    // pointerup only — iOS long-press cancels are handled separately so hold-steer can continue
    if (e.type !== 'pointercancel' && holdSteer.active && holdSteer.id === e.pointerId) {
      endPointSteer(e.pointerId);
    }
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      pinchStartDist = 0;
    }
    if (orbitDrag && e.pointerId === orbitDrag.id) orbitDrag = null;
  }
  function onWindowTouchEnd(e) {
    if (!holdSteer.active || holdSteer.source !== 'screen') return;
    if (!e.touches || e.touches.length === 0) endPointSteer(holdSteer.id);
  }

  /** Hold anywhere on the scene: walk toward the point while pressed, stop on release. */
  function onNavPointerDown(e) {
    if (isUiTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointers.size > 1 || gesturePinned) return;
    e.preventDefault?.();
    try { navSurfaceEl?.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    holdSteer.active = true;
    holdSteer.id = e.pointerId;
    holdSteer.source = 'screen';
    const ok = updateHoldSteerFromScreen(e.clientX, e.clientY);
    if (ok) steerStartedPending = true;
    else endPointSteer(e.pointerId);
  }
  function onNavPointerMove(e) {
    if (!holdSteer.active || holdSteer.source !== 'screen' || holdSteer.id !== e.pointerId) return;
    if (activePointers.size > 1 || gesturePinned) {
      endPointSteer(e.pointerId);
      return;
    }
    updateHoldSteerFromScreen(e.clientX, e.clientY);
  }
  function onNavPointerUp(e) {
    if (holdSteer.id === e.pointerId) endPointSteer(e.pointerId);
    try { navSurfaceEl?.releasePointerCapture?.(e.pointerId); } catch { /* ignore */ }
  }
  // iOS long-press often fires pointercancel / lostpointercapture while the finger
  // is still down. Keep steering alive and stop only when touches actually end.
  function onNavPointerCancel(e) {
    if (!holdSteer.active || holdSteer.source !== 'screen') return;
    if (e.pointerId != null && holdSteer.id != null && e.pointerId !== holdSteer.id) return;
    // Do not endPointSteer — touchend/touchcancel below handles real lifts.
  }
  function onNavTouchMove(e) {
    if (!holdSteer.active || holdSteer.source !== 'screen') return;
    if (!e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    updateHoldSteerFromScreen(t.clientX, t.clientY);
  }
  function onNavTouchEnd(e) {
    if (!holdSteer.active || holdSteer.source !== 'screen') return;
    if (!e.touches || e.touches.length === 0) {
      endPointSteer(holdSteer.id);
      return;
    }
    // Multi-touch still down (e.g. pinch) — leave steer to existing pinch logic.
  }
  function onNavSelectStart(e) {
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) return;
    e.preventDefault();
  }

  function unbindNavSurfaceListeners(el) {
    if (!el) return;
    el.removeEventListener('pointerdown', onNavPointerDown);
    el.removeEventListener('pointermove', onNavPointerMove);
    el.removeEventListener('pointerup', onNavPointerUp);
    el.removeEventListener('pointercancel', onNavPointerCancel);
    el.removeEventListener('lostpointercapture', onNavPointerCancel);
    el.removeEventListener('touchmove', onNavTouchMove);
    el.removeEventListener('touchend', onNavTouchEnd);
    el.removeEventListener('touchcancel', onNavTouchEnd);
    el.removeEventListener('contextmenu', onContext);
    el.removeEventListener('selectstart', onNavSelectStart);
  }

  function bindNavSurface(el) {
    if (!el) return;
    if (navSurfaceEl) unbindNavSurfaceListeners(navSurfaceEl);
    navSurfaceEl = el;
    hardenPlaySurface(el);
    el.style.cursor = 'crosshair';
    el.addEventListener('pointerdown', onNavPointerDown, { passive: false });
    el.addEventListener('pointermove', onNavPointerMove, { passive: true });
    el.addEventListener('pointerup', onNavPointerUp, { passive: true });
    el.addEventListener('pointercancel', onNavPointerCancel, { passive: true });
    el.addEventListener('lostpointercapture', onNavPointerCancel);
    el.addEventListener('touchmove', onNavTouchMove, { passive: true });
    el.addEventListener('touchend', onNavTouchEnd, { passive: false });
    el.addEventListener('touchcancel', onNavTouchEnd, { passive: false });
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('selectstart', onNavSelectStart);
  }
  function onContext(e) { e.preventDefault(); }
  function onWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      return;
    }
    if (isUiTarget(e.target)) return;
    e.preventDefault();
    const delta = Math.sign(e.deltaY);
    if (delta > 0) zoomOut(0.12);
    else if (delta < 0) zoomIn(0.12);
  }

  window.addEventListener('pointerdown', onPointerDown, { passive: false });
  window.addEventListener('pointermove', onPointerMove, { passive: false });
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('touchend', onWindowTouchEnd, { passive: false });
  window.addEventListener('touchcancel', onWindowTouchEnd, { passive: false });
  window.addEventListener('contextmenu', onContext);
  window.addEventListener('selectstart', onNavSelectStart);
  window.addEventListener('wheel', onWheel, { passive: false });

  function bindZoomControls({ zoomInBtn, zoomOutBtn, labelEl } = {}) {
    zoomLabelEl = labelEl || null;
    zoomInBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomIn(); });
    zoomOutBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomOut(); });
    applyZoomScale(zoomScale, { toastChange: false });
  }

  const stickState = { active: false, dx: 0, dy: 0, pointerId: null };
  function bindStick(el) {
    if (!el) return;
    const knob = el.querySelector('.stick-knob');
    const rectOf = () => el.getBoundingClientRect();
    const setFrom = (clientX, clientY) => {
      const r = rectOf();
      let dx = (clientX - (r.left + r.width / 2)) / (r.width * 0.42);
      let dy = (clientY - (r.top + r.height / 2)) / (r.height * 0.42);
      const len = Math.hypot(dx, dy) || 1;
      if (len > 1) { dx /= len; dy /= len; }
      // Deadzone so near-center releases feel clean
      if (len < 0.12) { dx = 0; dy = 0; }
      stickState.dx = dx;
      stickState.dy = dy;
      if (knob) {
        knob.style.transition = 'none';
        knob.style.transform = `translate(${dx * 34}px, ${dy * 34}px)`;
      }
    };
    const end = (e) => {
      if (e?.pointerId != null && stickState.pointerId != null && e.pointerId !== stickState.pointerId) {
        return;
      }
      stickState.active = false;
      stickState.dx = 0;
      stickState.dy = 0;
      stickState.pointerId = null;
      if (knob) {
        knob.style.transition = 'transform 140ms ease-out';
        knob.style.transform = 'translate(0px, 0px)';
      }
      try { el.releasePointerCapture?.(e?.pointerId); } catch { /* ignore */ }
    };
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      endPointSteer();
      stickState.active = true;
      stickState.pointerId = e.pointerId;
      try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      setFrom(e.clientX, e.clientY);
    }, { passive: false });
    el.addEventListener('pointermove', (e) => {
      if (!stickState.active || e.pointerId !== stickState.pointerId) return;
      setFrom(e.clientX, e.clientY);
    });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  function bindInteract(btn) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); input.interact = true; });
    btn.addEventListener('pointerup', () => { input.interact = false; });
    btn.addEventListener('pointercancel', () => { input.interact = false; });
  }

  function bindJump(btn) {
    if (!btn) return;
    jumpBtnEl = btn;
    const startHold = (e) => {
      e.preventDefault();
      e.stopPropagation();
      try { btn.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      if (!jumpHeld) {
        jumpHeld = true;
        jumpHoldStart = performance.now();
        jumpPressConsumed = false;
      }
      btn.classList.add('held');
    };
    const endHold = (e) => {
      e?.preventDefault?.();
      if (jumpHeld) {
        const heldFor = performance.now() - jumpHoldStart;
        const wasFlyingNow = flying;
        jumpHeld = false;
        jumpHoldStart = 0;
        if (wasFlyingNow) {
          exitFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
          input.flyToggled = true;
        } else if (!jumpPressConsumed && heldFor < HOLD_FLY_MS) {
          jumpTapQueued = true;
        }
      }
      btn.classList.remove('held');
      try { btn.releasePointerCapture?.(e?.pointerId); } catch { /* ignore */ }
    };
    btn.style.touchAction = 'none';
    btn.addEventListener('pointerdown', startHold, { passive: false });
    btn.addEventListener('pointerup', endHold, { passive: false });
    btn.addEventListener('pointercancel', endHold, { passive: false });
    btn.addEventListener('lostpointercapture', endHold);
  }

  function bindDescend(btn) {
    if (!btn) return;
    descendBtnEl = btn;
    // Descend no longer primary — release jump lands. Keep as soft sink while held in air before release.
    const down = (e) => {
      e.preventDefault();
      try { btn.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
      descendHeld = true;
      btn.classList.add('held');
    };
    const up = (e) => {
      e?.preventDefault?.();
      descendHeld = false;
      btn.classList.remove('held');
    };
    btn.style.touchAction = 'none';
    btn.addEventListener('pointerdown', down, { passive: false });
    btn.addEventListener('pointerup', up, { passive: false });
    btn.addEventListener('pointercancel', up, { passive: false });
  }

  function bindFly(btn) {
    if (!btn) return;
    bindDescend(btn);
  }

  function enterFly(groundY) {
    if (flying) return;
    flying = true;
    airborne = true;
    jumpPressConsumed = true;
    const minAlt = groundY + FLY_ENTRY_ALT;
    if (playerRoot.position.y < minAlt) playerRoot.position.y = minAlt;
    airVy = Math.max(airVy, 5);
  }

  function exitFly(groundY) {
    if (!flying) return;
    flying = false;
    jumpPressConsumed = true;
    airborne = true;
    // Auto-drop toward ground
    airVy = -Math.max(10, (playerRoot.position.y - groundY) * 0.55);
  }

  function syncTouchLabels() {
    if (jumpBtnEl) {
      jumpBtnEl.classList.toggle('flying', flying);
      jumpBtnEl.setAttribute(
        'aria-label',
        flying ? 'Release to land' : 'Jump, hold to fly'
      );
      jumpBtnEl.textContent = flying ? 'RELEASE' : 'JUMP';
    }
    if (descendBtnEl) {
      // Optional: hide while using release-to-land
      descendBtnEl.hidden = true;
    }
  }

  function readInput() {
    let x = 0; let z = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) z -= 1;
    if (keys.KeyS || keys.ArrowDown) z += 1;
    if (stickState.active) { x += stickState.dx; z += stickState.dy; }
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    input.x = x; input.z = z;
    input.sprint = !!(keys.ShiftLeft || keys.ShiftRight);

    if (keys.KeyF && !input._fLatch) {
      input._fLatch = true;
      input.flyToggled = true;
      const gY = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);
      if (flying) exitFly(gY);
      else enterFly(gY);
    }
    if (!keys.KeyF) input._fLatch = false;

    if (jumpHeld && !flying) {
      const heldFor = performance.now() - jumpHoldStart;
      if (heldFor >= HOLD_FLY_MS) {
        enterFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
        input.flyToggled = true;
      }
    }

    input.jumpPressed = false;
    if (jumpTapQueued) {
      jumpTapQueued = false;
      if (!flying && !airborne) input.jumpPressed = true;
    }

    input.jumpHeld = jumpHeld;
    input.fly = flying;

    const interactHeld = !!(keys.KeyE || input.interact);
    input.interactPressed = interactQueued || (interactHeld && !interactLatch);
    interactQueued = false;
    interactLatch = interactHeld;

    syncTouchLabels();
  }

  function update(dt) {
    input.flyToggled = false;
    input.zoomChanged = false;
    input.steerStarted = steerStartedPending;
    steerStartedPending = false;
    input.steerActive = holdSteer.active;
    // Stick must read zero when not touched (auto-center)
    if (!stickState.active) {
      stickState.dx = 0;
      stickState.dy = 0;
    }
    readInput();
    if (keys.KeyQ) yaw += 1.8 * dt;
    if (keys.KeyR) yaw -= 1.8 * dt;

    const manualMove = stickState.active || Math.abs(input.x) > 0.08 || Math.abs(input.z) > 0.08;
    if (manualMove && holdSteer.active) endPointSteer();

    // Stick/WASD are camera-relative (land/view stay fixed; avatar turns into movement)
    const camForward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const camRight = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(camRight, input.x)
      .addScaledVector(camForward, -input.z);

    // Hold-to-steer: walk toward a locked world aim (map/camera stay fixed → no rotate loops)
    if (holdSteer.active && !manualMove && !flying) {
      if (holdSteer.hasAim) {
        // Recompute direction from current position to locked aim; do NOT re-project screen
        const dx = holdSteer.aimX - playerRoot.position.x;
        const dz = holdSteer.aimZ - playerRoot.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.85) {
          // Reached aim while still holding — idle until finger moves or releases
          wish.set(0, 0, 0);
          holdSteer.wx = 0;
          holdSteer.wz = 0;
        } else {
          holdSteer.wx = dx / dist;
          holdSteer.wz = dz / dist;
          holdSteer.sprint = dist > 22;
          wish.set(holdSteer.wx, 0, holdSteer.wz);
        }
      } else {
        wish.set(holdSteer.wx, 0, holdSteer.wz);
      }
      if (holdSteer.sprint) input.sprint = true;
    }
    if (navMarker?.visible && holdSteer.active && holdSteer.hasAim) {
      const gy = world.sampleHeight(holdSteer.aimX, holdSteer.aimZ);
      navMarker.position.set(holdSteer.aimX, gy + 0.05, holdSteer.aimZ);
      navMarker.rotation.y += dt * 2.2;
    }

    const groundY = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);

    if (flying) {
      airborne = true;
      const maxSpeed = input.sprint ? FLY_BOOST : FLY_SPEED;
      if (wish.lengthSq() > 1e-6) {
        wish.normalize().multiplyScalar(maxSpeed);
        vel.x += (wish.x - vel.x) * Math.min(1, FLY_ACCEL * dt / maxSpeed);
        vel.z += (wish.z - vel.z) * Math.min(1, FLY_ACCEL * dt / maxSpeed);
        const face = Math.atan2(vel.x, vel.z);
        let diff = face - playerRoot.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRoot.rotation.y += diff * Math.min(1, TURN_SMOOTH * dt);
        playerRoot.userData.moving = true;
      } else {
        vel.x *= Math.max(0, 1 - 2.5 * dt);
        vel.z *= Math.max(0, 1 - 2.5 * dt);
        playerRoot.userData.moving = vel.lengthSq() > 0.4;
      }

      let vyWish = 0;
      if (jumpHeld) vyWish += maxSpeed * 0.7;
      if (keys.ControlLeft || keys.ControlRight || keys.KeyC || descendHeld) {
        vyWish -= maxSpeed * 0.7;
      }
      // Soft hover while held without climb intent
      if (jumpHeld && vyWish === 0) vyWish = 0;
      airVy += (vyWish - airVy) * Math.min(1, 6 * dt);
      playerRoot.position.y += airVy * dt;

      const minY = groundY + 2.2;
      if (playerRoot.position.y < minY) {
        playerRoot.position.y = minY;
        airVy = Math.max(0, airVy);
      }
      if (playerRoot.position.y > groundY + 160) {
        playerRoot.position.y = groundY + 160;
        airVy = Math.min(0, airVy);
      }
      playerRoot.userData.sprint = !!input.sprint;
      playerRoot.userData.flying = true;
      activeCharacter?.setAnim?.('fly');
    } else {
      playerRoot.userData.flying = false;
      const maxSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
      if (wish.lengthSq() > 1e-6) {
        wish.normalize();
        const target = wish.multiplyScalar(maxSpeed);
        vel.x += (target.x - vel.x) * Math.min(1, ACCEL * dt / maxSpeed);
        vel.z += (target.z - vel.z) * Math.min(1, ACCEL * dt / maxSpeed);
        const face = Math.atan2(vel.x, vel.z);
        let diff = face - playerRoot.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRoot.rotation.y += diff * Math.min(1, TURN_SMOOTH * dt);
        playerRoot.userData.moving = true;
        playerRoot.userData.sprint = !!input.sprint;
      } else {
        const damp = Math.min(1, DECEL * dt / Math.max(1, maxSpeed));
        vel.x *= (1 - damp);
        vel.z *= (1 - damp);
        if (vel.lengthSq() < 0.05) { vel.x = 0; vel.z = 0; }
        playerRoot.userData.moving = vel.lengthSq() > 0.2;
        playerRoot.userData.sprint = false;
      }

      if (!airborne && input.jumpPressed) {
        airborne = true;
        airVy = JUMP_V;
        activeCharacter?.setAnim?.('jump');
      }
      if (airborne) {
        airVy -= GRAVITY * dt;
        playerRoot.position.y += airVy * dt;
        if (playerRoot.position.y <= groundY) {
          playerRoot.position.y = groundY;
          airborne = false;
          airVy = 0;
        }
      } else {
        playerRoot.position.y = groundY;
      }
    }

    playerRoot.userData.airborne = airborne || flying;

    const nextX = playerRoot.position.x + vel.x * dt;
    const nextZ = playerRoot.position.z + vel.z * dt;
    const clamped = world.clampToWorld(nextX, nextZ);
    playerRoot.position.x = clamped.x;
    playerRoot.position.z = clamped.z;
    if (!airborne && !flying) {
      playerRoot.position.y = world.sampleHeight(clamped.x, clamped.z);
    }

    const horiz = Math.hypot(vel.x, vel.z);
    const ref = flying ? FLY_BOOST : RUN_SPEED;
    playerRoot.userData.moveSpeed = flying
      ? Math.min(1, horiz / ref)
      : (input.sprint
        ? Math.min(1, Math.max(0.2, horiz / RUN_SPEED))
        : Math.min(1, Math.max(0.2, horiz / WALK_SPEED)));

    if (!flying && !airborne && horiz > 0.35) {
      stridePhase += horiz * dt * (input.sprint ? 1.55 : 1.15);
    }
    playerRoot.userData.stridePhase = stridePhase;

    if (activeCharacter?.animate) {
      activeCharacter.animate(dt, {
        moving: !!playerRoot.userData.moving || horiz > 0.4,
        sprint: !!playerRoot.userData.sprint,
        moveSpeed: playerRoot.userData.moveSpeed,
        horizSpeed: horiz,
        stridePhase,
        airborne: airborne || flying,
        flying,
        guarding: false
      });
    }

    // Camera/yaw stay fixed while the avatar rotates into movement (prevents steer loops).
    // Q/R and right-drag still orbit the view manually.

    const zoom = currentZoom();
    const camDist = flying ? FLY_CAM_DIST * (0.75 + zoomScale * 0.35) : zoom.dist;
    const camH = flying ? FLY_CAM_HEIGHT * (0.75 + zoomScale * 0.3) : zoom.height;
    const target = new THREE.Vector3(
      playerRoot.position.x + Math.sin(yaw) * camDist,
      playerRoot.position.y + camH,
      playerRoot.position.z + Math.cos(yaw) * camDist
    );
    camera.position.lerp(target, 1 - Math.exp(-(flying ? 4.5 : 10) * dt));

    if (flying) {
      const look = new THREE.Vector3(
        playerRoot.position.x - Math.sin(yaw) * 16,
        Math.max(groundY + 1, playerRoot.position.y - 12),
        playerRoot.position.z - Math.cos(yaw) * 16
      );
      camera.lookAt(look);
      camera.fov += (FLY_FOV - camera.fov) * Math.min(1, 4 * dt);
      camera.updateProjectionMatrix();
      const fog = sceneFog(world);
      if (fog && fog.isFogExp2) fog.density = 0.0004;
    } else {
      camera.lookAt(
        playerRoot.position.x,
        playerRoot.position.y + zoom.lookY,
        playerRoot.position.z
      );
      camera.fov += (zoom.fov - camera.fov) * Math.min(1, 6 * dt);
      camera.updateProjectionMatrix();
      const fog = sceneFog(world);
      if (fog && fog.isFogExp2) fog.density = 0.0011;
    }

    wasFlying = flying;
    return input;
  }

  function sceneFog(w) {
    try {
      return w?.root?.parent?.fog || null;
    } catch {
      return null;
    }
  }

  function setYaw(v) { yaw = v; }
  function getYaw() { return yaw; }
  function getFacing() { return playerRoot.rotation.y; }
  /** Optional one-shot: place camera behind avatar (does not keep following). */
  function syncCameraToFacing() {
    yaw = playerRoot.rotation.y + Math.PI;
  }
  function setCharacter(c) { activeCharacter = c; }
  function isFlying() { return flying; }
  function setFlying(v) {
    const groundY = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);
    if (v) enterFly(groundY);
    else exitFly(groundY);
  }

  function nearestMarker(markers, maxDist = 12) {
    let best = null; let bestD = maxDist;
    const px = playerRoot.position.x; const pz = playerRoot.position.z;
    for (const m of Object.values(markers)) {
      const d = Math.hypot(m.position.x - px, m.position.z - pz);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best ? { marker: best, dist: bestD } : null;
  }

  function nearestRelic(relics, maxDist = 7) {
    let best = null; let bestD = maxDist;
    const px = playerRoot.position.x; const pz = playerRoot.position.z;
    for (const r of relics) {
      if (r.userData.taken) continue;
      const d = Math.hypot(r.position.x - px, r.position.z - pz);
      if (d < bestD) { bestD = d; best = r; }
    }
    return best;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('pointerdown', onPointerDown);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerUp);
    window.removeEventListener('touchend', onWindowTouchEnd);
    window.removeEventListener('touchcancel', onWindowTouchEnd);
    window.removeEventListener('contextmenu', onContext);
    window.removeEventListener('selectstart', onNavSelectStart);
    window.removeEventListener('wheel', onWheel);
    document.removeEventListener('gesturestart', onGesture);
    document.removeEventListener('gesturechange', onGesture);
    document.removeEventListener('gestureend', onGesture);
    if (navSurfaceEl) {
      unbindNavSurfaceListeners(navSurfaceEl);
      navSurfaceEl = null;
    }
    endPointSteer();
    if (navMarker?.parent) navMarker.parent.remove(navMarker);
    navMarker = null;
  }

  // Start looking at the avatar's back (facing +Z → camera at -Z)
  yaw = playerRoot.rotation.y + Math.PI;
  applyZoomScale(zoomScale, { toastChange: false });

  return {
    update, setYaw, getYaw, getFacing, syncCameraToFacing, setCharacter,
    bindStick, bindInteract, bindJump, bindFly, bindDescend, bindNavSurface,
    bindZoomControls, zoomIn, zoomOut, cycleZoom, getZoom: currentZoom,
    beginPointSteer, updatePointSteer, endPointSteer, isHoldSteering,
    nearestMarker, nearestRelic, dispose, isFlying, setFlying,
    get position() { return playerRoot.position; },
    get velocity() { return vel; },
    get zoomScale() { return zoomScale; }
  };
}
