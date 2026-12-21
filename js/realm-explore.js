// Third-person explore — walk, run, hold-to-fly, pinch zoom, hold-to-steer.
import * as THREE from './vendor/three/three.module.min.js';
import { hardenPlaySurface } from './realm-browser-zoom.js';
import { aimAssist } from './realm-aim.js';

export const LOCOMOTION = Object.freeze({
  COYOTE_SEC: 0.10,
  BUFFER_SEC: 0.12,
  MAX_GROUND_TRAVEL: 1.2,
  WALK_SPEED: 4.2,
  RUN_SPEED: 8,
  FLY_CRUISE: 13,
  FLY_BOOST: 18,
  // A slow frame must still move this much simulated time, or a 10 fps
  // machine crawls. Cap avoids a multi-second hitch tunneling through walls.
  MAX_FRAME_DT: 0.45
});

const WALK_SPEED = LOCOMOTION.WALK_SPEED;
const RUN_SPEED = LOCOMOTION.RUN_SPEED;
const FLY_CRUISE = LOCOMOTION.FLY_CRUISE;
const FLY_BOOST = LOCOMOTION.FLY_BOOST;
const ACCEL = 28;
const DECEL = 32;
const FLY_ACCEL = 18;
const TURN_SMOOTH = 16;
const FLY_YAW_RATE = 3.4;
const JUMP_V = 8.5;
const GRAVITY = 22;
const FALL_GRAVITY = GRAVITY * 1.5;
const HOLD_FLY_MS = 420;
const DOUBLE_TAP_MS = 320;

/** Real frame delta in seconds. Clamped, never discarded down to a single 50ms slice. */
export function frameDelta(previous, now) {
  const raw = Math.max(0, (now - previous) / 1000);
  return Math.min(LOCOMOTION.MAX_FRAME_DT, raw);
}

/**
 * Run one displayed frame as 60 Hz slices of at most MAX_FRAME_DT.
 * One-shot edges (interact, jump) are remembered from any slice. A slow
 * frame must not drop the press that happened on the first slice, and it
 * must not let flight speed compound past the cruise cap.
 */
export function substepSimulation(update, realDt) {
  const budget = Math.min(LOCOMOTION.MAX_FRAME_DT, Math.max(0, realDt));
  const STEP = 1 / 60;
  const groundSpeedLimit = LOCOMOTION.MAX_GROUND_TRAVEL / budget;
  let left = budget;
  let last = null;
  const edges = {
    interactPressed: false,
    jumpPressed: false,
    flyToggled: false,
    zoomChanged: false,
    steerStarted: false,
    flyEmpty: false,
    landed: false
  };
  while (left > 1e-4) {
    const step = Math.min(STEP, left);
    left -= step;
    if (!(step > 0)) break;
    last = update(step, groundSpeedLimit);
    if (!last) continue;
    if (last.interactPressed) edges.interactPressed = true;
    if (last.jumpPressed) edges.jumpPressed = true;
    if (last.flyToggled) edges.flyToggled = true;
    if (last.zoomChanged) edges.zoomChanged = true;
    if (last.steerStarted) edges.steerStarted = true;
    if (last.flyEmpty) edges.flyEmpty = true;
    if (last.landed) edges.landed = true;
  }
  if (last) Object.assign(last, edges);
  return last;
}
export const HIT_STOP_SEC = 0.065;
export const HIT_TEXT_MS = 700;
export const HIT_SHAKE_PX = 4;

export function exploreFogDensity(flying) {
  return flying ? 0.009 : 0.012;
}

/** Skip the shake when the last displayed frame was already a hitch. */
export function hitShakePixels(frameMs, pixels = HIT_SHAKE_PX) {
  if (!(frameMs >= 0) || frameMs > 100) return 0;
  return pixels;
}

const FLY_FOV = 68;
const BASE_FOV = 54;
// Continuous Apple-style zoom: lower scale = closer camera (pinch-out zooms in)
const ZOOM_MIN = 0.72;
const ZOOM_MAX = 1.28;
const BASE_DIST = 6.0;
const BASE_HEIGHT = 2.35;
const BASE_LOOK_Y = 1.15;
const FLY_CAM_DIST = 16;
const FLY_CAM_HEIGHT = 8;

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createExplorer({ camera, playerRoot, world, character = null, hooks = {} }) {
  const activeWorld = world;
  let yawGoal = null;
  let faceGoalQueued = false;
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
  let flightBlend = 0;
  let shoulder = 0;
  let grace = 0;
  let bufferedJump = 0;

  let jumpHeld = false;
  let jumpHoldStart = 0;
  let jumpPressConsumed = false;
  let jumpTapQueued = false;
  let lastSpaceTap = -Infinity;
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
  let navSurfaceEl = null, touchTarget = null;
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
  const FLY_STAMINA_MAX = 100;
  let flyStamina = FLY_STAMINA_MAX;
  let shakePx = 0;
  let shakePhase = 0;
  let frameMs = 16;
  let lastSafe = { x: playerRoot.position.x, z: playerRoot.position.z, y: playerRoot.position.y };
  let attack = null;
  const attackQueued = { id: null };
  let attackBtnHeld = false;

  function feetY(x, z) {
    if (typeof activeWorld.groundY === 'function') return activeWorld.groundY(x, z);
    return activeWorld.sampleHeight(x, z);
  }

  function attackTargets() {
    const list = [];
    const dummy = activeWorld.practiceTarget ? activeWorld.practiceTarget(playerRoot.position) : activeWorld.trainingDummy;
    if (dummy) list.push({ x: dummy.position.x, z: dummy.position.z });
    const markers = activeWorld.markers || {};
    for (const m of Object.values(markers)) {
      if (m?.userData?.bossId || m?.userData?.kind === 'boss') {
        list.push({ x: m.position.x, z: m.position.z });
      }
    }
    return list;
  }

  function beginAttack(id) {
    if (!id || attack) return;
    const aim = aimAssist({
      x: playerRoot.position.x,
      z: playerRoot.position.z,
      yaw: playerRoot.rotation.y,
      targets: attackTargets()
    });
    if (aim) {
      playerRoot.rotation.y = aim.yaw;
      const lunge = Math.min(0.55, Math.max(0.15, aim.dist * 0.28));
      playerRoot.position.x += Math.sin(aim.yaw) * lunge;
      playerRoot.position.z += Math.cos(aim.yaw) * lunge;
    }
    attack = {
      id,
      t: 0,
      dur: id === 'kick' ? 0.36 : id === 'special' ? 0.55 : 0.28,
      hit: false,
      aimed: !!aim
    };
    activeCharacter?.setAnim?.(id);
    hooks.onSwing?.(id);
  }

  function noteSpaceRelease(heldFor, wasFlyingNow) {
    const now = performance.now();
    if (wasFlyingNow) {
      // Releasing Space descends. A very short tap while already flying also lands.
      input.flyRelease = true;
      if (heldFor < 180) {
        exitFly(feetY(playerRoot.position.x, playerRoot.position.z));
        input.flyToggled = true;
      }
      return;
    }
    if (jumpPressConsumed) return;
    const double = now - lastSpaceTap < DOUBLE_TAP_MS;
    lastSpaceTap = now;
    if (double || heldFor >= HOLD_FLY_MS) {
      enterFly(feetY(playerRoot.position.x, playerRoot.position.z));
      input.flyToggled = true;
      return;
    }
  }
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
    if (down && !e.repeat && e.code === 'KeyE') interactQueued = true;

    if (e.code === 'Space') {
      if (down) {
        if (!jumpHeld) {
          jumpHeld = true;
          jumpHoldStart = performance.now();
          if (!flying) jumpTapQueued = true;
          jumpPressConsumed = false;
        }
      } else if (jumpHeld) {
        const heldFor = performance.now() - jumpHoldStart;
        const wasFlyingNow = flying;
        jumpHeld = false;
        jumpHoldStart = 0;
        noteSpaceRelease(heldFor, wasFlyingNow);
      }
      e.preventDefault();
    }
    if (e.code === 'KeyC' && down && !e.repeat && !flying) jumpTapQueued = true;

    const modified = e.ctrlKey || e.metaKey;
    if (!modified && down && (e.code === 'Equal' || e.key === '=' || e.code === 'NumpadAdd' || e.code === 'BracketRight')) {
      zoomIn();
      e.preventDefault();
    }
    if (!modified && down && (e.code === 'Minus' || e.key === '-' || e.code === 'NumpadSubtract' || e.code === 'BracketLeft')) {
      zoomOut();
      e.preventDefault();
    }
    if (!modified && down && e.code === 'KeyV') {
      // A tap can key-up before the next sim step. Queue it here, the way E does.
      faceGoalQueued = true;
      e.preventDefault();
    }
    if (down && !modified && (e.code === 'KeyJ' || e.code === 'KeyK' || e.code === 'KeyO')) {
      attackQueued.id = e.code === 'KeyJ' ? 'punch' : e.code === 'KeyK' ? 'kick' : 'special';
      e.preventDefault();
    }
    if (down && !e.repeat && !modified && e.code === 'KeyG') {
      hooks.onDawn?.();
      e.preventDefault();
    }

    if (!modified && [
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
  const turns = new Map();
  const controlEvents = new AbortController();
  function releaseHeldInputs() {
    turns.clear();
    for (const code of Object.keys(keys)) keys[code] = false;
    jumpHeld = false;
    jumpHoldStart = 0;
    jumpTapQueued = false;
    bufferedJump = 0;
    lastSpaceTap = -Infinity;
    input.interact = false;
    interactLatch = false;
    interactQueued = false;
    stickState.active = false;
    stickState.dx = 0;
    stickState.dy = 0;
  }
  const onBlur = () => releaseHeldInputs();
  const onVisibility = () => {
    if (document.hidden) releaseHeldInputs();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onVisibility);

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
    const clamped = activeWorld.clampToWorld(x, z);
    const gy = activeWorld.sampleHeight(clamped.x, clamped.z);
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
    const clamped = activeWorld.clampToWorld(groundHit.x, groundHit.z);
    return { x: clamped.x, z: clamped.z, y: activeWorld.sampleHeight(clamped.x, clamped.z) };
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
    const clamped = activeWorld.clampToWorld(x, z);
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
    const clamped = activeWorld.clampToWorld(x, z);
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
    if (touchTarget?.(e)) return;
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

  function bindNavSurface(el, target = null) {
    touchTarget = target;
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
    // Ctrl/Cmd+wheel is browser zoom. Plain wheel zooms the camera.
    if (e.ctrlKey || e.metaKey) return;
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

  function bindZoomControls({ zoomInBtn, zoomOutBtn, labelEl, leftBtn, rightBtn } = {}) {
    const options = {signal:controlEvents.signal};
    for (const [btn,dir] of [[leftBtn,1],[rightBtn,-1]]) {
      if (!btn) continue;
      btn.addEventListener('pointerdown', e => {
        if (e.button !== 0) return;
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        turns.set(e.pointerId,dir);
      },options);
      for (const event of ['pointerup','pointercancel','lostpointercapture']) {
        btn.addEventListener(event,e=>turns.delete(e.pointerId),options);
      }
    }
    zoomLabelEl = labelEl || null;
    zoomInBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomIn(); });
    zoomOutBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomOut(); });
    applyZoomScale(zoomScale, { toastChange: false });
  }

  const stickState = { active: false, dx: 0, dy: 0, pointerId: null };
  function bindStick(el) {
    if (!el) return;
    const knob = el.querySelector('.stick-knob');
    let bounds, travel;
    const setFrom = (clientX, clientY) => {
      const r = bounds;
      let dx = (clientX - (r.left + r.width / 2)) / (r.width * 0.42);
      let dy = (clientY - (r.top + r.height / 2)) / (r.height * 0.42);
      const len = Math.hypot(dx, dy) || 1;
      if (len > 1) { dx /= len; dy /= len; }
      // Remap the active range continuously so a small push allows a slow walk.
      if (len <= 1) {
        const gain = Math.max(0, len - 0.1) / (0.9 * len);
        dx *= gain;
        dy *= gain;
      }
      stickState.dx = dx;
      stickState.dy = dy;
      if (knob) {
        knob.style.transition = 'none';
        knob.style.transform = `translate(${dx * travel}px, ${dy * travel}px)`;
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
      if (stickState.active) return;
      bounds = el.getBoundingClientRect();
      travel = Math.max(0, (bounds.width - (knob?.offsetWidth || 0)) / 2);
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
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); interactQueued = true; input.interact = true; });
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
        if (!flying) jumpTapQueued = true;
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
        noteSpaceRelease(heldFor, wasFlyingNow);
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
    if ((activeWorld.rooms?.active || activeWorld.dojo?.contains(playerRoot.position.x, playerRoot.position.z) || activeWorld.cave?.inside(playerRoot.position.x,playerRoot.position.z))) {
      jumpPressConsumed = true;
      return;
    }
    if (flyStamina < 12) {
      input.flyEmpty = true;
      return;
    }
    flying = true;
    grace = bufferedJump = 0;
    jumpTapQueued = false;
    airborne = true;
    jumpPressConsumed = true;
    if (playerRoot.position.y < groundY + 1.3) playerRoot.position.y = groundY + 1.5;
    airVy = Math.min(2, Math.max(airVy, 1.2));
    hooks.onFlyStart?.();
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
    input.sprint = !!(keys.ShiftLeft || keys.ShiftRight)
      || (stickState.active && Math.hypot(stickState.dx, stickState.dy) >= 0.85);

    if (keys.KeyF && !input._fLatch) {
      input._fLatch = true;
      input.flyToggled = true;
      const gY = feetY(playerRoot.position.x, playerRoot.position.z);
      if (flying) exitFly(gY);
      else enterFly(gY);
    }
    if (!keys.KeyF) input._fLatch = false;

    if (jumpHeld && !flying && !jumpPressConsumed) {
      const heldFor = performance.now() - jumpHoldStart;
      if (heldFor >= HOLD_FLY_MS) {
        enterFly(feetY(playerRoot.position.x, playerRoot.position.z));
        input.flyToggled = true;
        jumpPressConsumed = true;
      }
    }

    input.jumpPressed = false;
    if (jumpTapQueued) {
      jumpTapQueued = false;
      if (!flying) bufferedJump = LOCOMOTION.BUFFER_SEC;
    }

    input.jumpHeld = jumpHeld;
    input.fly = flying;

    const interactHeld = !!(keys.KeyE || input.interact);
    input.interactPressed = interactQueued || (interactHeld && !interactLatch);
    interactQueued = false;
    interactLatch = interactHeld;

    syncTouchLabels();
  }

  function update(dt, groundSpeedLimit = Infinity) {
    input.flyToggled = false;
    input.flyEmpty = false;
    input.flyRelease = false;
    input.landed = false;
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
    let turn=(keys.KeyQ ? 1 : 0)-(keys.KeyR ? 1 : 0);
    for (const direction of turns.values()) turn+=direction;
    if (turn) {
      yaw += Math.sign(turn)*1.8*dt;
      yawGoal = null;
    }
    if (yawGoal != null) {
      let diff = yawGoal - yaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      yaw += diff * Math.min(1, dt * 6);
      if (Math.abs(diff) < 0.03) {
        yaw = yawGoal;
        yawGoal = null;
      }
    }
    if (keys.KeyV && !input._vLatch) {
      input._vLatch = true;
      faceGoalQueued = true;
    }
    if (!keys.KeyV) input._vLatch = false;
    input.faceGoal = faceGoalQueued;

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
      const gy = activeWorld.sampleHeight(holdSteer.aimX, holdSteer.aimZ);
      navMarker.position.set(holdSteer.aimX, gy + 0.05, holdSteer.aimZ);
      navMarker.rotation.y += dt * 2.2;
    }

    const groundY = feetY(playerRoot.position.x, playerRoot.position.z);
    if (attackQueued.id) {
      beginAttack(attackQueued.id);
      attackQueued.id = null;
    }

    if (flying) {
      airborne = true;
      // Steer the camera with A/D or the stick. Flight always follows that view.
      if (Math.abs(input.x) > 0.05) yaw -= input.x * FLY_YAW_RATE * dt;
      const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
      // W flies the way the camera looks at cruise. Shift is the only boost.
      // The cap is the horizontal speed vector, reapplied every slice, so a
      // 0.45 s frame split into 60 Hz steps cannot add cruise on top of leftover speed.
      // Boost only while Shift is actually down. A steer flag must not raise the cap.
      const boosting = !!(keys.ShiftLeft || keys.ShiftRight);
      let cap = boosting ? FLY_BOOST : FLY_CRUISE;
      if (!boosting && input.z > 0.12) cap = FLY_CRUISE * 0.45;
      flyStamina = Math.max(0, flyStamina - (cap > FLY_CRUISE ? 14 : 8) * dt);
      const blend = 1 - Math.exp(-FLY_ACCEL * dt / FLY_CRUISE);
      vel.x += (forward.x * cap - vel.x) * blend;
      vel.z += (forward.z * cap - vel.z) * blend;
      const flySpeed = Math.hypot(vel.x, vel.z);
      if (flySpeed > cap) {
        const scale = cap / flySpeed;
        vel.x *= scale;
        vel.z *= scale;
      }
      const face = Math.atan2(forward.x, forward.z);
      let diff = face - playerRoot.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerRoot.rotation.y += diff * Math.min(1, TURN_SMOOTH * dt);
      playerRoot.userData.moving = true;
      playerRoot.userData.sprint = cap > FLY_CRUISE;

      let vyWish = jumpHeld ? 2.2 : -6;
      if (keys.ControlLeft || keys.ControlRight || keys.KeyC || descendHeld) vyWish = -10;
      airVy += (vyWish - airVy) * Math.min(1, 4 * dt);
      const vyCap = boosting ? 4 : 2.4;
      airVy = Math.max(-10, Math.min(vyCap, airVy));
      playerRoot.position.y += airVy * dt;
      const minY = groundY + (jumpHeld ? 1.35 : 0);
      if (playerRoot.position.y < minY) {
        playerRoot.position.y = minY;
        airVy = 0;
      }
      if (playerRoot.position.y > groundY + 36) {
        playerRoot.position.y = groundY + 36;
        airVy = Math.min(0, airVy);
      }
      const gap = playerRoot.position.y - groundY;
      if (!jumpHeld && gap <= 0.05) {
        exitFly(groundY);
        playerRoot.position.y = groundY;
        input.flyToggled = true;
      }
      if (flyStamina <= 0) {
        exitFly(groundY);
        input.flyToggled = true;
        input.flyEmpty = true;
      }
    } else {
      const maxSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
      const speedStep = (airborne ? 0.65 : 1) * dt;
      if (wish.lengthSq() > 1e-6) {
        const pressure = stickState.active ? Math.min(1, wish.length() * 1.3) : 1;
        const target = wish.normalize().multiplyScalar(maxSpeed * pressure);
        const dx = target.x - vel.x, dz = target.z - vel.z;
        const gain = Math.min(1, ACCEL * speedStep / (Math.hypot(dx,dz) || 1));
        vel.x += dx * gain;
        vel.z += dz * gain;
        const face = Math.atan2(vel.x, vel.z);
        let diff = face - playerRoot.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        playerRoot.rotation.y += diff * Math.min(1, TURN_SMOOTH * dt);
      } else {
        const damp = Math.min(1, DECEL * speedStep / (vel.length() || 1));
        vel.x *= (1 - damp);
        vel.z *= (1 - damp);
        if (vel.lengthSq() < 0.05) { vel.x = 0; vel.z = 0; }
      }

      if (bufferedJump > 0 && (!airborne || grace > 0)) {
        input.jumpPressed = true;
        grace = bufferedJump = 0;
        airborne = true;
        airVy = JUMP_V;
        hooks.onJump?.();
      }
      bufferedJump = Math.max(0, bufferedJump - dt);
      grace = Math.max(0, grace - dt);
      if (airborne) {
        airVy -= (airVy > 0 ? GRAVITY : FALL_GRAVITY) * dt;
        playerRoot.position.y += airVy * dt;
      } else {
        flyStamina = Math.min(FLY_STAMINA_MAX, flyStamina + 24 * dt);
      }
    }

    // Limit horizontal travel only. Inputs, gravity and animation keep their clocks.
    if (!flying) vel.clampLength(0, RUN_SPEED);
    const speed = Math.hypot(vel.x, vel.z);
    const moveDt = !flying && speed > groundSpeedLimit ? dt * groundSpeedLimit / speed : dt;
    let nextX = playerRoot.position.x + vel.x * moveDt;
    let nextZ = playerRoot.position.z + vel.z * moveDt;
    const clamped = activeWorld.clampToWorld(nextX, nextZ);
    nextX = clamped.x;
    nextZ = clamped.z;
    const radial = Math.hypot(nextX, nextZ);
    const limit = activeWorld.playRadius || 140;
    if (radial > limit) {
      const nx = nextX / radial;
      const nz = nextZ / radial;
      nextX = nx * limit;
      nextZ = nz * limit;
      const outward = vel.x * nx + vel.z * nz;
      if (outward > 0) {
        vel.x -= outward * nx;
        vel.z -= outward * nz;
      }
    }
    if (activeWorld.collision) {
      const resolved = activeWorld.collision.resolve(nextX, nextZ, playerRoot.position.y, 0.48);
      nextX = resolved.x;
      nextZ = resolved.z;
      if (resolved.stuck) {
        nextX = lastSafe.x;
        nextZ = lastSafe.z;
        vel.x = 0;
        vel.z = 0;
      }
    }
    // Animate the distance actually covered, including wall slides and hitch limits.
    const distance = Math.hypot(nextX-playerRoot.position.x, nextZ-playerRoot.position.z);
    const horiz = dt > 0 ? Math.min(speed, distance / dt) : speed;
    playerRoot.position.x = nextX;
    playerRoot.position.z = nextZ;
    playerRoot.rotation.x = 0;
    playerRoot.rotation.z = 0;
    if (!flying) {
      const stand = feetY(nextX, nextZ);
      if (!airborne && playerRoot.position.y - stand > 0.25) {
        airborne = true;
        grace = LOCOMOTION.COYOTE_SEC;
      }
      if (airborne && airVy <= 0 && playerRoot.position.y <= stand) {
        airborne = false;
        grace = airVy = 0;
        input.landed = true;
        hooks.onLand?.();
      }
      if (!airborne) playerRoot.position.y = stand;
    }
    playerRoot.userData.airborne = airborne;
    playerRoot.userData.flying = flying;
    if (!airborne) {
      if (!activeWorld.collision?.overlaps(nextX, nextZ, playerRoot.position.y, 0.35)) {
        lastSafe = { x: nextX, z: nextZ, y: playerRoot.position.y };
      }
    }

    if (!flying) {
      playerRoot.userData.moving = horiz > 0.35;
      playerRoot.userData.sprint = input.sprint && horiz > WALK_SPEED;
    }
    const ref = flying ? FLY_BOOST : playerRoot.userData.sprint ? RUN_SPEED : WALK_SPEED;
    playerRoot.userData.moveSpeed = Math.min(1, horiz / ref);
    if (!airborne && horiz > 0.35) {
      stridePhase += distance * (playerRoot.userData.sprint ? 1.55 : 1.15);
    }
    playerRoot.userData.stridePhase = stridePhase;

    if (attack) {
      attack.t += dt;
      if (!attack.hit && attack.t > attack.dur * 0.28 && attack.t < attack.dur * 0.72) {
        attack.hit = true;
        hooks.onMelee?.({
          x: playerRoot.position.x,
          y: playerRoot.position.y,
          z: playerRoot.position.z,
          yaw: playerRoot.rotation.y,
          reach: attack.id === 'special' ? 3.3 : 2.6,
          id: attack.id
        });
      }
      if (attack.t >= attack.dur) attack = null;
    }
    input.flyStamina = flyStamina / FLY_STAMINA_MAX;
    input.sprinting = !airborne && input.sprint && playerRoot.userData.moving;
    input.attacking = !!attack;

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

    const shot = typeof window !== 'undefined' ? window.__realmShot : null;
    if (shot?.position && shot?.lookAt) {
      camera.position.set(shot.position.x, shot.position.y, shot.position.z);
      camera.lookAt(shot.lookAt.x, shot.lookAt.y, shot.lookAt.z);
      if (shot.fov) {
        camera.fov = shot.fov;
        camera.updateProjectionMatrix();
      }
      return input;
    }

    const zoom = currentZoom();
    const indoors = !flying && (activeWorld.rooms?.active || activeWorld.dojo?.contains(playerRoot.position.x, playerRoot.position.z) || activeWorld.cave?.inside(playerRoot.position.x,playerRoot.position.z));
    const camDist = (flying ? FLY_CAM_DIST * (0.72 + zoomScale * 0.28) : indoors ? Math.min(zoom.dist,3.8) : zoom.dist);
    const camH = (flying ? FLY_CAM_HEIGHT * (0.7 + zoomScale * 0.25) : zoom.height);
    const headX = playerRoot.position.x;
    const headY = playerRoot.position.y + 1.35;
    const headZ = playerRoot.position.z;
    const target = new THREE.Vector3(headX + Math.sin(yaw) * camDist,
      playerRoot.position.y + camH, headZ + Math.cos(yaw) * camDist);
    // Offset the view so the target stays visible behind the hero's shoulder.
    shoulder += ((indoors ? 1 : 0)-shoulder) * (1-Math.exp(-6*dt));
    const sideX = Math.cos(yaw)*shoulder;
    const sideZ = -Math.sin(yaw)*shoulder;
    target.x += sideX;
    target.z += sideZ;
    // Ease back out, but constrain the actual interpolated position immediately.
    camera.position.lerp(target, 1 - Math.exp(-(flying ? 4.5 : 10) * dt));
    if (activeWorld.collision?.segmentHit) {
      const eye = camera.position;
      const hit = activeWorld.collision.segmentHit(headX, headY, headZ, eye.x, eye.y, eye.z);
      if (hit) {
        const pull = Math.max(0, hit.t - 0.01);
        eye.set(headX + (eye.x-headX)*pull, headY + (eye.y-headY)*pull, headZ + (eye.z-headZ)*pull);
      }
    }
    if (indoors) camera.position.y = Math.min(camera.position.y,groundY+4.35);
    // Ease the aim point through takeoff and touchdown along with the camera.
    flightBlend += ((flying ? 1 : 0) - flightBlend) * (1 - Math.exp(-7 * dt));
    const lookY = playerRoot.position.y + zoom.lookY;
    const ahead = 10 * flightBlend;
    camera.lookAt(
      headX - Math.sin(yaw) * ahead + sideX*.32,
      THREE.MathUtils.lerp(lookY, Math.max(groundY + 1, playerRoot.position.y - 4), flightBlend),
      headZ - Math.cos(yaw) * ahead + sideZ*.32
    );
    const targetFov = flying ? FLY_FOV : zoom.fov + (input.sprinting ? 7 : 0);
    camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
    camera.updateProjectionMatrix();
    const fog = sceneFog(world);
    if (fog?.isFogExp2) fog.density = exploreFogDensity(flying);
    if (shakePx > 0.15 && frameMs <= 100) {
      shakePhase += dt * 8 * Math.PI * 2;
      const dist = Math.max(1.5, camera.position.distanceTo(playerRoot.position));
      const viewH = (typeof window !== 'undefined' && window.innerHeight) || 800;
      const worldPerPx = (2 * dist * Math.tan((camera.fov * Math.PI / 180) / 2)) / viewH;
      const amp = shakePx * worldPerPx;
      camera.position.x += Math.sin(shakePhase) * amp;
      camera.position.y += Math.cos(shakePhase) * amp * 0.35;
      shakePx *= Math.exp(-6 * dt);
    } else if (frameMs > 100) {
      shakePx = 0;
    }

    return input;
  }

  function sceneFog(w) {
    try {
      return w?.root?.parent?.fog || null;
    } catch {
      return null;
    }
  }

  function setYaw(v) { yaw = v; yawGoal = null; }
  function requestFaceGoal(dest, force = false) {
    if (!dest || !Number.isFinite(dest.x) || !Number.isFinite(dest.z)) return;
    const dx = dest.x - playerRoot.position.x;
    const dz = dest.z - playerRoot.position.z;
    if (!force && Math.hypot(dx, dz) < 0.8) return;
    yawGoal = Math.atan2(-dx, -dz);
  }
  function consumeFaceGoal() {
    const pending = faceGoalQueued;
    faceGoalQueued = false;
    return pending;
  }
  function getYaw() { return yaw; }
  function getFacing() { return playerRoot.rotation.y; }
  /** Optional one-shot: place camera behind avatar (does not keep following). */
  function syncCameraToFacing() {
    yaw = playerRoot.rotation.y + Math.PI;
  }
  function travel(x,z,angle=0) {
    releaseHeldInputs();
    endPointSteer();
    lastSafe={x,z,y:feetY(x,z)};
    playerRoot.rotation.y=angle+Math.PI;
    resetView();
    setYaw(angle);
  }
  function resetView() {
    syncCameraToFacing();
    applyZoomScale(0.78, { toastChange: false });
    const spawn = activeWorld.config?.spawn || { x: 0, z: -2 };
    let x = lastSafe?.x ?? spawn.x ?? 0;
    let z = lastSafe?.z ?? spawn.z ?? 0;
    let y = feetY(x, z);
    if (activeWorld.collision?.overlaps(x, z, y, 0.45)) {
      x = spawn.x || 0;
      z = spawn.z ?? -2;
      y = feetY(x, z);
    }
    playerRoot.position.set(x, y, z);
    vel.set(0, 0, 0);
    if (flying) {
      exitFly(y);
      input.flyToggled = true;
    }
    airborne = false;
    grace = bufferedJump = airVy = 0;
    lastSafe = { x, z, y };
  }
  function queueAttack(id = 'punch') { attackQueued.id = id; }
  function noteFrame(ms) { frameMs = ms; }
  function bumpShake(pixels = HIT_SHAKE_PX) {
    const allowed = hitShakePixels(frameMs, pixels);
    if (allowed <= 0) return;
    shakePx = Math.max(shakePx, allowed);
  }
  function bindAttack(btn) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      attackQueued.id = 'punch';
    }, { passive: false });
  }
  function setCharacter(c) { activeCharacter = c; }
  function isFlying() { return flying; }
  function setFlying(v) {
    const groundY = activeWorld.sampleHeight(playerRoot.position.x, playerRoot.position.z);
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
    controlEvents.abort();
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('visibilitychange', onVisibility);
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
    update, getWorld: () => activeWorld, setYaw, getYaw, requestFaceGoal, consumeFaceGoal, getFacing, syncCameraToFacing, resetView, travel, setCharacter,
    queueAttack, bindAttack, bumpShake, noteFrame,
    get hitStopFrameMs() { return frameMs; },
    getFlyStamina: () => flyStamina / FLY_STAMINA_MAX,
    bindStick, bindInteract, bindJump, bindFly, bindDescend, bindNavSurface,
    bindZoomControls, zoomIn, zoomOut, cycleZoom, getZoom: currentZoom,
    beginPointSteer, updatePointSteer, endPointSteer, isHoldSteering,
    nearestMarker, nearestRelic, dispose, isFlying, setFlying,
    pressKey(code, down) { onKey({ code, key: '', ctrlKey: false, metaKey: false, preventDefault() {} }, !!down); },
    releaseHeldInputs,
    get position() { return playerRoot.position; },
    get velocity() { return vel; },
    get zoomScale() { return zoomScale; }
  };
}
