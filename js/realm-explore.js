// Third-person explore — walk, run, hold-to-fly (release lands), pinch zoom, tap-to-move.
import * as THREE from './vendor/three/three.module.min.js';

const WALK_SPEED = 7.5;
const RUN_SPEED = 16.5;
const FLY_SPEED = 32;
const FLY_BOOST = 52;
const ACCEL = 30;
const DECEL = 34;
const FLY_ACCEL = 22;
const TURN_SMOOTH = 12;
const JUMP_V = 11.5;
const GRAVITY = 26;
const HOLD_FLY_MS = 260;
const FLY_ENTRY_ALT = 12;
const FLY_FOV = 68;
const BASE_FOV = 54;
const NAV_ARRIVE = 1.35;
const CAM_FOLLOW_RATE = 7.5;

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
    jumpHeld: false, zoomChanged: false, zoomLabel: 'close', navSet: false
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
  let navTarget = null; // { x, z }
  let navMarker = null;
  let tapCandidate = null;
  let freeLookUntil = 0;
  let navSurfaceEl = null;
  let navSetPending = false;
  const raycaster = new THREE.Raycaster();
  const groundHit = new THREE.Vector3();
  const ndc = new THREE.Vector2();
  // Avatar model faces +Z at rotation.y = 0
  const faceForward = (rotY) => new THREE.Vector3(Math.sin(rotY), 0, Math.cos(rotY));
  const faceRight = (rotY) => new THREE.Vector3(Math.cos(rotY), 0, -Math.sin(rotY));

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

  function setNavTarget(x, z, { toast = true } = {}) {
    const clamped = world.clampToWorld(x, z);
    navTarget = { x: clamped.x, z: clamped.z };
    const marker = ensureNavMarker();
    const gy = world.sampleHeight(clamped.x, clamped.z);
    marker.position.set(clamped.x, gy + 0.05, clamped.z);
    marker.visible = true;
    if (toast) navSetPending = true;
    return navTarget;
  }

  function clearNavTarget() {
    if (!navTarget) return;
    navTarget = null;
    if (navMarker) navMarker.visible = false;
  }

  function getNavTarget() { return navTarget; }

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
    // Intersect a ground plane near the player, then snap to terrain height
    const planeY = playerRoot.position.y;
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -planeY);
    if (!raycaster.ray.intersectPlane(plane, groundHit)) {
      // Fallback: project far along the ray onto y≈ground under feet
      const dir = raycaster.ray.direction;
      if (Math.abs(dir.y) < 1e-4) return null;
      const t = (planeY - raycaster.ray.origin.y) / dir.y;
      if (t < 0) return null;
      groundHit.copy(raycaster.ray.origin).addScaledVector(dir, t);
    }
    const clamped = world.clampToWorld(groundHit.x, groundHit.z);
    return { x: clamped.x, z: clamped.z, y: world.sampleHeight(clamped.x, clamped.z) };
  }

  function tryNavFromTap(clientX, clientY) {
    const hit = screenToGround(clientX, clientY);
    if (!hit) return false;
    // Ignore taps extremely close under the avatar (likely UI misfires)
    const d = Math.hypot(hit.x - playerRoot.position.x, hit.z - playerRoot.position.z);
    if (d < 1.5) return false;
    setNavTarget(hit.x, hit.z);
    return true;
  }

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
      tapCandidate = null;
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchStartZoom = zoomScale;
      e.preventDefault();
      return;
    }
    if (e.pointerType === 'mouse' && e.button === 2) {
      orbitDrag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      freeLookUntil = performance.now() + 2500;
      e.preventDefault();
      return;
    }
  }
  function onPointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: performance.now() });
    }
    if (tapCandidate && e.pointerId === tapCandidate.id) {
      const moved = Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y);
      if (moved > 18) tapCandidate = null;
    }
    if (activePointers.size >= 2 && pinchStartDist > 0) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const ratio = dist / pinchStartDist;
      applyZoomScale(pinchStartZoom / Math.max(0.2, ratio));
      e.preventDefault();
      tapCandidate = null;
    }
    if (!orbitDrag || e.pointerId !== orbitDrag.id) return;
    const dx = e.clientX - orbitDrag.x;
    orbitDrag.x = e.clientX;
    orbitDrag.y = e.clientY;
    yaw -= dx * 0.005;
    freeLookUntil = performance.now() + 2500;
  }
  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) {
      pinchStartDist = 0;
    }
    if (orbitDrag && e.pointerId === orbitDrag.id) orbitDrag = null;
  }

  /** Dedicated scene-canvas tap-to-move (more reliable than window-level taps). */
  function onNavPointerDown(e) {
    if (isUiTarget(e.target)) {
      tapCandidate = null;
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (activePointers.size > 1) {
      tapCandidate = null;
      return;
    }
    tapCandidate = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      t: performance.now()
    };
  }
  function onNavPointerUp(e) {
    const tap = tapCandidate;
    if (!tap || tap.id !== e.pointerId) return;
    tapCandidate = null;
    if (activePointers.size > 1 || gesturePinned || pinchStartDist > 0) return;
    const held = performance.now() - tap.t;
    const moved = Math.hypot((e.clientX ?? tap.x) - tap.x, (e.clientY ?? tap.y) - tap.y);
    if (held <= 550 && moved <= 18) {
      tryNavFromTap(tap.x, tap.y);
    }
  }

  function bindNavSurface(el) {
    if (!el) return;
    if (navSurfaceEl) {
      navSurfaceEl.removeEventListener('pointerdown', onNavPointerDown);
      navSurfaceEl.removeEventListener('pointerup', onNavPointerUp);
      navSurfaceEl.removeEventListener('pointercancel', onNavPointerUp);
    }
    navSurfaceEl = el;
    el.style.touchAction = 'none';
    el.addEventListener('pointerdown', onNavPointerDown, { passive: true });
    el.addEventListener('pointerup', onNavPointerUp, { passive: true });
    el.addEventListener('pointercancel', onNavPointerUp, { passive: true });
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
  window.addEventListener('contextmenu', onContext);
  window.addEventListener('wheel', onWheel, { passive: false });

  function bindZoomControls({ zoomInBtn, zoomOutBtn, labelEl } = {}) {
    zoomLabelEl = labelEl || null;
    zoomInBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomIn(); });
    zoomOutBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomOut(); });
    applyZoomScale(zoomScale, { toastChange: false });
  }

  const stickState = { active: false, dx: 0, dy: 0 };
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
      stickState.dx = dx; stickState.dy = dy;
      if (knob) knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
    };
    const end = () => {
      stickState.active = false; stickState.dx = 0; stickState.dy = 0;
      if (knob) knob.style.transform = 'translate(0,0)';
    };
    el.addEventListener('pointerdown', (e) => {
      stickState.active = true;
      el.setPointerCapture(e.pointerId);
      setFrom(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => { if (stickState.active) setFrom(e.clientX, e.clientY); });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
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

  function angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function update(dt) {
    input.flyToggled = false;
    input.zoomChanged = false;
    // Preserve taps that happened between frames
    input.navSet = navSetPending;
    navSetPending = false;
    readInput();
    if (keys.KeyQ) {
      yaw += 1.8 * dt;
      freeLookUntil = performance.now() + 1800;
    }
    if (keys.KeyR) {
      yaw -= 1.8 * dt;
      freeLookUntil = performance.now() + 1800;
    }

    const manualMove = stickState.active || Math.abs(input.x) > 0.08 || Math.abs(input.z) > 0.08;
    if (manualMove) clearNavTarget();

    // Move relative to avatar facing so left/right/front/back match what the avatar sees
    const faceY = playerRoot.rotation.y;
    const forward = faceForward(faceY);
    const right = faceRight(faceY);
    const wish = new THREE.Vector3()
      .addScaledVector(right, input.x)
      .addScaledVector(forward, -input.z);

    // Tap-to-move: steer toward pinned world point when stick/WASD idle
    if (navTarget && !manualMove && !flying) {
      const dx = navTarget.x - playerRoot.position.x;
      const dz = navTarget.z - playerRoot.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist <= NAV_ARRIVE) {
        clearNavTarget();
      } else {
        wish.set(dx / dist, 0, dz / dist);
      }
    }
    if (navMarker?.visible && navTarget) {
      const gy = world.sampleHeight(navTarget.x, navTarget.z);
      navMarker.position.set(navTarget.x, gy + 0.05, navTarget.z);
      navMarker.rotation.y += dt * 1.2;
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

    // Always keep the camera behind the avatar so the world view matches facing
    // (Q/R or right-drag briefly free-look, then re-lock).
    if (performance.now() > freeLookUntil && !orbitDrag) {
      const desiredYaw = playerRoot.rotation.y + Math.PI;
      const rate = (playerRoot.userData.moving || navTarget) ? CAM_FOLLOW_RATE : CAM_FOLLOW_RATE * 0.85;
      yaw += angleDiff(desiredYaw, yaw) * Math.min(1, rate * dt);
    }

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
  /** Snap camera directly behind current avatar facing. */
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
    window.removeEventListener('contextmenu', onContext);
    window.removeEventListener('wheel', onWheel);
    document.removeEventListener('gesturestart', onGesture);
    document.removeEventListener('gesturechange', onGesture);
    document.removeEventListener('gestureend', onGesture);
    if (navSurfaceEl) {
      navSurfaceEl.removeEventListener('pointerdown', onNavPointerDown);
      navSurfaceEl.removeEventListener('pointerup', onNavPointerUp);
      navSurfaceEl.removeEventListener('pointercancel', onNavPointerUp);
      navSurfaceEl = null;
    }
    if (navMarker?.parent) navMarker.parent.remove(navMarker);
    navMarker = null;
    navTarget = null;
  }

  // Start looking at the avatar's back (facing +Z → camera at -Z)
  yaw = playerRoot.rotation.y + Math.PI;
  applyZoomScale(zoomScale, { toastChange: false });

  return {
    update, setYaw, getYaw, getFacing, syncCameraToFacing, setCharacter,
    bindStick, bindInteract, bindJump, bindFly, bindDescend, bindNavSurface,
    bindZoomControls, zoomIn, zoomOut, cycleZoom, getZoom: currentZoom,
    setNavTarget, clearNavTarget, getNavTarget,
    nearestMarker, nearestRelic, dispose, isFlying, setFlying,
    get position() { return playerRoot.position; },
    get velocity() { return vel; },
    get zoomScale() { return zoomScale; }
  };
}
