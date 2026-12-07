// Third-person explore controls for Realm Quest.
import * as THREE from './vendor/three/three.module.min.js';

const MOVE_SPEED = 14;
const SPRINT_MUL = 1.65;
const TURN_SMOOTH = 10;

export function createExplorer({ camera, playerRoot, world }) {
  const keys = Object.create(null);
  const input = { x: 0, z: 0, sprint: false, interact: false, interactPressed: false };
  let yaw = 0;
  let interactLatch = false;
  let interactQueued = false;

  function onKey(e, down) {
    keys[e.code] = down;
    if (down && (e.code === 'KeyE' || e.code === 'Space')) interactQueued = true;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
      e.preventDefault();
    }
  }

  const onKeyDown = (e) => onKey(e, true);
  const onKeyUp = (e) => onKey(e, false);

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  // Touch stick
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
      if (knob) {
        knob.style.transform = `translate(${dx * 28}px, ${dy * 28}px)`;
      }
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
    const interactHeld = !!(keys.KeyE || keys.Space || input.interact);
    input.interactPressed = interactQueued || (interactHeld && !interactLatch);
    interactQueued = false;
    interactLatch = interactHeld;
  }

  function update(dt) {
    readInput();
    const speed = MOVE_SPEED * (input.sprint ? SPRINT_MUL : 1);
    // Camera-relative movement on XZ
    const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const move = new THREE.Vector3()
      .addScaledVector(right, input.x)
      .addScaledVector(forward, -input.z);
    if (move.lengthSq() > 1e-6) {
      move.normalize();
      const nextX = playerRoot.position.x + move.x * speed * dt;
      const nextZ = playerRoot.position.z + move.z * speed * dt;
      const clamped = world.clampToWorld(nextX, nextZ);
      // Soft building avoidance near plaza — push out of dense footprints
      playerRoot.position.x = clamped.x;
      playerRoot.position.z = clamped.z;
      const face = Math.atan2(move.x, move.z);
      let diff = face - playerRoot.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      playerRoot.rotation.y += diff * Math.min(1, TURN_SMOOTH * dt);
      playerRoot.userData.moving = true;
    } else {
      playerRoot.userData.moving = false;
    }
    const y = world.sampleHeight(playerRoot.position.x, playerRoot.position.z);
    playerRoot.position.y = y;

    // Follow cam
    const camDist = 11;
    const camHeight = 5.5;
    const target = new THREE.Vector3(
      playerRoot.position.x + Math.sin(yaw) * camDist,
      playerRoot.position.y + camHeight,
      playerRoot.position.z + Math.cos(yaw) * camDist
    );
    camera.position.lerp(target, 1 - Math.exp(-6 * dt));
    camera.lookAt(
      playerRoot.position.x,
      playerRoot.position.y + 1.6,
      playerRoot.position.z
    );

    return input;
  }

  function setYaw(v) { yaw = v; }

  function nearestMarker(markers, maxDist = 6) {
    let best = null;
    let bestD = maxDist;
    const px = playerRoot.position.x;
    const pz = playerRoot.position.z;
    for (const m of Object.values(markers)) {
      const d = Math.hypot(m.position.x - px, m.position.z - pz);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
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
      if (d < bestD) {
        bestD = d;
        best = r;
      }
    }
    return best;
  }

  function dispose() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
  }

  return {
    update,
    setYaw,
    bindStick,
    bindInteract,
    nearestMarker,
    nearestRelic,
    dispose,
    get position() { return playerRoot.position; }
  };
}
