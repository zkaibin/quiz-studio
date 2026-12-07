// Third-person explore controls — accel, strafe, sprint, jump, camera orbit.
import * as THREE from './vendor/three/three.module.min.js';

const WALK_SPEED = 7.5;
const RUN_SPEED = 14.5;
const ACCEL = 28;
const DECEL = 34;
const TURN_SMOOTH = 12;
const JUMP_V = 11.5;
const GRAVITY = 24;
const CAM_DIST = 11;
const CAM_HEIGHT = 5.2;

export function createExplorer({ camera, playerRoot, world, character = null }) {
  let activeCharacter = character;
  const keys = Object.create(null);
  const input = {
    x: 0, z: 0, sprint: false, jump: false, jumpPressed: false,
    interact: false, interactPressed: false
  };
  let yaw = 0; // camera yaw around player
  let interactLatch = false;
  let interactQueued = false;
  let jumpLatch = false;
  let jumpQueued = false;

  const vel = new THREE.Vector3();
  let airVy = 0;
  let airborne = false;
  let orbitDrag = null;

  function onKey(e, down) {
    keys[e.code] = down;
    if (down && e.code === 'KeyE') interactQueued = true;
    if (down && (e.code === 'Space' || e.code === 'KeyC')) jumpQueued = true;
    if ([
      'KeyW', 'KeyA', 'KeyS', 'KeyD',
      'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
      'Space', 'KeyQ', 'KeyE', 'KeyC'
    ].includes(e.code)) {
      e.preventDefault();
    }
  }

  const onKeyDown = (e) => onKey(e, true);
  const onKeyUp = (e) => onKey(e, false);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Mouse orbit (right button / two-finger style via pointer)
  function onPointerDown(e) {
    if (e.button !== 2 && e.pointerType === 'mouse') return;
    if (e.pointerType === 'mouse' && e.button === 2) {
      orbitDrag = { x: e.clientX, y: e.clientY, id: e.pointerId };
      e.preventDefault();
    }
  }
  function onPointerMove(e) {
    if (!orbitDrag || e.pointerId !== orbitDrag.id) return;
    const dx = e.clientX - orbitDrag.x;
    orbitDrag.x = e.clientX;
    orbitDrag.y = e.clientY;
    yaw -= dx * 0.005;
  }
  function onPointerUp(e) {
    if (orbitDrag && e.pointerId === orbitDrag.id) orbitDrag = null;
  }
  function onContext(e) { e.preventDefault(); }

  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('contextmenu', onContext);

  const stickState = { active: false, dx: 0, dy: 0 };
  function bindStick(el) {
    if (!el) return;
    const knob = el.querySelector('.stick-knob');
    const rectOf = () => el.getBoundingClientRect();
    const setFrom = (clientX, clientY) => {
      const r = rectOf();
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      let dx = (clientX - cx) / (r.width * 0.42);
      let dy = (clientY - cy) / (r.height * 0.42);
      const len = Math.hypot(dx, dy) || 1;
      if (len > 1) { dx /= len; dy /= len; }
      stickState.dx = dx;
      stickState.dy = dy;
      if (knob) knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
    };
    const end = () => {
      stickState.active = false;
      stickState.dx = 0;
      stickState.dy = 0;
      if (knob) knob.style.transform = 'translate(0,0)';
    };
    el.addEventListener('pointerdown', (e) => {
      stickState.active = true;
      el.setPointerCapture(e.pointerId);
      setFrom(e.clientX, e.clientY);
    });
    el.addEventListener('pointermove', (e) => {
      if (!stickState.active) return;
      setFrom(e.clientX, e.clientY);
    });
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
  }

  function bindInteract(btn) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      input.interact = true;
    });
    btn.addEventListener('pointerup', () => { input.interact = false; });
  }

  function bindJump(btn) {
    if (!btn) return;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      jumpQueued = true;
    });
  }

  function readInput() {
    let x = 0;
    let z = 0;
    if (keys.KeyA || keys.ArrowLeft) x -= 1;
    if (keys.KeyD || keys.ArrowRight) x += 1;
    if (keys.KeyW || keys.ArrowUp) z -= 1;
    if (keys.KeyS || keys.ArrowDown) z += 1;
    if (stickState.active) {
      x += stickState.dx;
      z += stickState.dy;
    }
    const len = Math.hypot(x, z);
    if (len > 1) { x /= len; z /= len; }
    input.x = x;
    input.z = z;
    input.sprint = !!(keys.ShiftLeft || keys.ShiftRight);

    const interactHeld = !!(keys.KeyE || input.interact);
    input.interactPressed = interactQueued || (interactHeld && !interactLatch);
    interactQueued = false;
    interactLatch = interactHeld;

    input.jumpPressed = jumpQueued || ((keys.Space || keys.KeyC) && !jumpLatch);
    jumpQueued = false;
    jumpLatch = !!(keys.Space || keys.KeyC);
  }

  function update(dt) {
    readInput();
    if (keys.KeyQ) yaw += 1.8 * dt;
    if (keys.KeyR) yaw -= 1.8 * dt;

    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(right, input.x)
      .addScaledVector(forward, -input.z);

    const maxSpeed = input.sprint ? RUN_SPEED : WALK_SPEED;
    if (wish.lengthSq() > 1e-6) {
      wish.normalize();
      const target = wish.multiplyScalar(maxSpeed);
      vel.x += (target.x - vel.x) * Math.min(1, ACCEL * dt / maxSpeed);
      vel.z += (target.z - vel.z) * Math.min(1, ACCEL * dt / maxSpeed);
      // Face move direction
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

    // Jump
    const groundY = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);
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
    playerRoot.userData.airborne = airborne;

    const nextX = playerRoot.position.x + vel.x * dt;
    const nextZ = playerRoot.position.z + vel.z * dt;
    const clamped = world.clampToWorld(nextX, nextZ);
    playerRoot.position.x = clamped.x;
    playerRoot.position.z = clamped.z;
    if (!airborne) {
      playerRoot.position.y = world.sampleHeight(clamped.x, clamped.z);
    }

    const speed = Math.hypot(vel.x, vel.z);
    playerRoot.userData.moveSpeed = Math.min(1, speed / RUN_SPEED);

    // Character animation
    if (activeCharacter?.animate) {
      activeCharacter.animate(dt, {
        moving: !!playerRoot.userData.moving,
        sprint: !!playerRoot.userData.sprint,
        moveSpeed: playerRoot.userData.moveSpeed,
        airborne,
        guarding: false
      });
    }

    // Follow camera
    const target = new THREE.Vector3(
      playerRoot.position.x + Math.sin(yaw) * CAM_DIST,
      playerRoot.position.y + CAM_HEIGHT,
      playerRoot.position.z + Math.cos(yaw) * CAM_DIST
    );
    camera.position.lerp(target, 1 - Math.exp(-7 * dt));
    camera.lookAt(
      playerRoot.position.x,
      playerRoot.position.y + 1.55,
      playerRoot.position.z
    );

    return input;
  }

  function setYaw(v) { yaw = v; }
  function setCharacter(c) { activeCharacter = c; }

  function nearestMarker(markers, maxDist = 6) {
    let best = null;
    let bestD = maxDist;
    const px = playerRoot.position.x;
    const pz = playerRoot.position.z;
    for (const m of Object.values(markers)) {
      const d = Math.hypot(m.position.x - px, m.position.z - pz);
      if (d < bestD) { bestD = d; best = m; }
    }
    return best ? { marker: best, dist: bestD } : null;
  }

  function nearestRelic(relics, maxDist = 3.2) {
    let best = null;
    let bestD = maxDist;
    const px = playerRoot.position.x;
    const pz = playerRoot.position.z;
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
    update,
    setYaw,
    setCharacter,
    bindStick,
    bindInteract,
    bindJump,
    nearestMarker,
    nearestRelic,
    dispose,
    get position() { return playerRoot.position; },
    get velocity() { return vel; }
  };
}
