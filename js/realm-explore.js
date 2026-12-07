// Third-person explore — walk, run, hold-jump fly, camera orbit.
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
const GRAVITY = 24;
// Default close third-person — avatar fills the frame; zoom steps adjust further.
const ZOOM_PRESETS = [
  { dist: 4.6, height: 1.85, fov: 52, lookY: 1.05, label: 'close' },
  { dist: 6.8, height: 2.6, fov: 55, lookY: 1.2, label: 'mid' },
  { dist: 9.8, height: 3.8, fov: 58, lookY: 1.35, label: 'far' }
];
const FLY_CAM_DIST = 36;
const FLY_CAM_HEIGHT = 24;
const FLY_ENTRY_ALT = 14;
const HOLD_FLY_MS = 280;
const FLY_FOV = 68;
const DOUBLE_TAP_MS = 340;

export function createExplorer({ camera, playerRoot, world, character = null }) {
  let activeCharacter = character;
  const keys = Object.create(null);
  const input = {
    x: 0, z: 0, sprint: false, jump: false, jumpPressed: false,
    interact: false, interactPressed: false, fly: false, flyToggled: false,
    jumpHeld: false, zoomChanged: false, zoomLabel: 'close'
  };
  let yaw = 0;
  let interactLatch = false;
  let interactQueued = false;
  let flying = false;
  let wasFlying = false;

  // Jump / hold-to-fly (keyboard + touch share this state)
  // Use wall-clock for hold threshold so low FPS / capped dt still feels responsive.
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
  let zoomIndex = 0; // close by default
  let zoomLabelEl = null;
  let lastTapAt = 0;
  let tapCount = 0;
  let pinchStartDist = 0;
  let stridePhase = 0;
  const activePointers = new Map();

  function currentZoom() {
    return ZOOM_PRESETS[zoomIndex] || ZOOM_PRESETS[0];
  }

  function setZoomIndex(i, { toastChange = true } = {}) {
    zoomIndex = Math.max(0, Math.min(ZOOM_PRESETS.length - 1, i));
    const z = currentZoom();
    if (zoomLabelEl) zoomLabelEl.textContent = z.label;
    input.zoomChanged = toastChange;
    input.zoomLabel = z.label;
    return z;
  }

  function zoomIn() { return setZoomIndex(zoomIndex - 1); }
  function zoomOut() { return setZoomIndex(zoomIndex + 1); }
  function cycleZoom() {
    return setZoomIndex((zoomIndex + 1) % ZOOM_PRESETS.length);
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
        if (!jumpPressConsumed && heldFor < HOLD_FLY_MS) {
          jumpTapQueued = true;
        }
        jumpHeld = false;
        jumpHoldStart = 0;
      }
      e.preventDefault();
    }
    // C = grounded hop, or descend while flying (not hold-to-fly)
    if (e.code === 'KeyC' && down && !flying) {
      jumpTapQueued = true;
    }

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
      'button, a, input, .touch-controls, .explore-hud, .realm-minimap, .hud-actions, .overlay, .zoom-controls'
    ));
  }

  function onPointerDown(e) {
    activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (activePointers.size === 2) {
      const pts = [...activePointers.values()];
      pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
    }
    if (e.pointerType === 'mouse' && e.button === 2) {
      orbitDrag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      e.preventDefault();
    }
  }
  function onPointerMove(e) {
    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointers.size === 2 && pinchStartDist > 0) {
      const pts = [...activePointers.values()];
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      const delta = dist - pinchStartDist;
      if (Math.abs(delta) > 48) {
        if (delta > 0) zoomIn();
        else zoomOut();
        pinchStartDist = dist;
      }
    }
    if (!orbitDrag || e.pointerId !== orbitDrag.id) return;
    const dx = e.clientX - orbitDrag.x;
    orbitDrag.x = e.clientX;
    orbitDrag.y = e.clientY;
    yaw -= dx * 0.005;
  }
  function onPointerUp(e) {
    activePointers.delete(e.pointerId);
    if (activePointers.size < 2) pinchStartDist = 0;
    if (orbitDrag && e.pointerId === orbitDrag.id) orbitDrag = null;

    // Double-tap zoom in, triple-tap zoom out (ignore UI chrome)
    if (isUiTarget(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (orbitDrag) return;
    const now = performance.now();
    if (now - lastTapAt <= DOUBLE_TAP_MS) tapCount += 1;
    else tapCount = 1;
    lastTapAt = now;
    if (tapCount === 2) {
      zoomIn();
      tapCount = 0;
    } else if (tapCount >= 3) {
      zoomOut();
      tapCount = 0;
    }
  }
  function onContext(e) { e.preventDefault(); }
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('contextmenu', onContext);

  function bindZoomControls({ zoomInBtn, zoomOutBtn, labelEl } = {}) {
    zoomLabelEl = labelEl || null;
    zoomInBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomIn(); });
    zoomOutBtn?.addEventListener('click', (e) => { e.preventDefault(); zoomOut(); });
    setZoomIndex(zoomIndex, { toastChange: false });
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

  /** Jump / hold-to-fly. Works with iOS Safari via non-passive pointer + touch-action. */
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
        if (!jumpPressConsumed && heldFor < HOLD_FLY_MS) {
          jumpTapQueued = true;
        }
        jumpHeld = false;
        jumpHoldStart = 0;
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

  /** Optional descend control (shown while flying on touch). */
  function bindDescend(btn) {
    if (!btn) return;
    descendBtnEl = btn;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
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

  /** @deprecated Fly is hold-jump; keep for API compat (no-op / rebind as descend). */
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
    if (playerRoot.position.y < minAlt) {
      playerRoot.position.y = minAlt;
    }
    airVy = Math.max(airVy, 6);
  }

  function exitFly(groundY) {
    if (!flying) return;
    flying = false;
    jumpPressConsumed = true;
    // Drop into a short fall if high
    if (playerRoot.position.y > groundY + 1.5) {
      airborne = true;
      airVy = Math.min(airVy, -2);
    }
  }

  function syncTouchLabels() {
    if (jumpBtnEl) {
      jumpBtnEl.classList.toggle('flying', flying);
      jumpBtnEl.setAttribute('aria-label', flying ? 'Hold to climb, tap to land' : 'Jump, hold to fly');
      const label = jumpBtnEl.querySelector('.btn-label') || jumpBtnEl;
      if (label === jumpBtnEl) {
        jumpBtnEl.textContent = flying ? 'HOLD ↑' : 'JUMP';
      } else {
        label.textContent = flying ? 'HOLD ↑' : 'JUMP';
      }
    }
    if (descendBtnEl) {
      descendBtnEl.hidden = !flying;
      descendBtnEl.classList.toggle('active', flying);
    }
  }

  function readInput(dt) {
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

    // Keyboard F still toggles fly as a desktop shortcut
    if (keys.KeyF && !input._fLatch) {
      input._fLatch = true;
      input.flyToggled = true;
      if (flying) exitFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
      else enterFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
    }
    if (!keys.KeyF) input._fLatch = false;

    if (jumpHeld && !flying) {
      const heldFor = performance.now() - jumpHoldStart;
      if (heldFor >= HOLD_FLY_MS) {
        enterFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
        input.flyToggled = true;
      }
    }

    // Short tap: jump on ground, land while flying
    input.jumpPressed = false;
    if (jumpTapQueued) {
      jumpTapQueued = false;
      if (flying) {
        exitFly(world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
        input.flyToggled = true;
      } else if (!airborne) {
        input.jumpPressed = true;
      }
    }

    input.jumpHeld = jumpHeld || !!keys.Space;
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
    readInput(dt);
    if (keys.KeyQ) yaw += 1.8 * dt;
    if (keys.KeyR) yaw -= 1.8 * dt;

    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(right, input.x)
      .addScaledVector(forward, -input.z);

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

      // Hold jump / Space = climb; Ctrl / C / descend btn = sink
      let vyWish = 0;
      if (jumpHeld || keys.Space) vyWish += maxSpeed * 0.7;
      if (keys.ControlLeft || keys.ControlRight || keys.KeyC || descendHeld) {
        vyWish -= maxSpeed * 0.7;
      }
      airVy += (vyWish - airVy) * Math.min(1, 6 * dt);
      playerRoot.position.y += airVy * dt;

      const minY = groundY + 2.5;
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

    // Distance-based stride so legs keep cycling whenever we move
    if (!flying && !airborne && horiz > 0.35) {
      const gait = input.sprint ? 1.55 : 1.15;
      stridePhase += horiz * dt * gait;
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

    // Camera — close third-person by default; zoom presets + fly overview
    const zoom = currentZoom();
    const camDist = flying ? FLY_CAM_DIST * (0.85 + zoomIndex * 0.12) : zoom.dist;
    const camH = flying ? FLY_CAM_HEIGHT * (0.85 + zoomIndex * 0.1) : zoom.height;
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

    if (flying !== wasFlying) {
      wasFlying = flying;
    }

    return input;
  }

  function sceneFog(w) {
    try {
      // createRealmWorld adds root to the active THREE.Scene
      const scene = w?.root?.parent;
      return scene?.fog || null;
    } catch {
      return null;
    }
  }

  function setYaw(v) { yaw = v; }
  function getYaw() { return yaw; }
  function setCharacter(c) { activeCharacter = c; }
  function isFlying() { return flying; }
  function setFlying(v) {
    const groundY = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);
    if (v) enterFly(groundY);
    else exitFly(groundY);
  }

  function nearestMarker(markers, maxDist = 6) {
    let best = null; let bestD = maxDist;
    const px = playerRoot.position.x; const pz = playerRoot.position.z;
    for (const m of Object.values(markers)) {
      const d = Math.hypot(m.position.x - px, m.position.z - pz);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best ? { marker: best, dist: bestD } : null;
  }

  function nearestRelic(relics, maxDist = 3.2) {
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
    window.removeEventListener('contextmenu', onContext);
  }

  return {
    update, setYaw, getYaw, setCharacter, bindStick, bindInteract, bindJump, bindFly, bindDescend,
    bindZoomControls, zoomIn, zoomOut, cycleZoom, getZoom: currentZoom,
    nearestMarker, nearestRelic, dispose, isFlying, setFlying,
    get position() { return playerRoot.position; },
    get velocity() { return vel; },
    get zoomIndex() { return zoomIndex; }
  };
}
