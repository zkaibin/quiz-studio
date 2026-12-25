// Side-view 3D fighters for Stick Man Fighter.
// Loads the shared Realm cast GLBs through Arena Clash's builder. Fight logic stays in games.js.
import * as T from './vendor/three/three.module.min.js';
import { arenaCast, buildArenaModel } from './arena-cast.js';

const LOGICAL_W = 720;
const LOGICAL_H = 320;
const FIGHTER_PX = 108;

export function castIdFor(characterKey) {
  return arenaCast[characterKey] || null;
}

export function portraitUrl(characterKey) {
  const id = castIdFor(characterKey);
  return id ? 'assets/arena/' + id + '.webp' : null;
}

export function canUseWebGL() {
  try {
    const probe = document.createElement('canvas');
    return !!(probe.getContext('webgl') || probe.getContext('experimental-webgl'));
  } catch {
    return false;
  }
}

export function isLowEndDevice() {
  const memory = navigator.deviceMemory;
  const cores = navigator.hardwareConcurrency;
  const coarse = window.matchMedia?.('(pointer: coarse)').matches;
  if (memory && memory <= 2) return true;
  if (cores && cores <= 2 && coarse) return true;
  return false;
}

function attackName(fighter) {
  if (!fighter.attackType || fighter.attackTimer <= 0) return null;
  if (fighter.projectile) return 'blast';
  if (fighter.attackType === 'kick') return 'kick';
  if (fighter.attackType === 'uppercut') return 'uppercut';
  if (fighter.attackType === 'dash') return 'dash';
  return 'punch';
}

export function createStickFight3D(arena, sourceCanvas) {
  const canvas = document.createElement('canvas');
  canvas.className = 'stickfight-canvas stickfight-3d-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  arena.appendChild(canvas);

  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: !window.matchMedia?.('(pointer: coarse)').matches,
    powerPreference: 'low-power'
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(
    -LOGICAL_W / 2, LOGICAL_W / 2,
    LOGICAL_H / 2, -LOGICAL_H / 2,
    -400, 400
  );
  camera.position.set(0, 0, 200);
  camera.lookAt(0, 0, 0);

  const slots = {
    p1: { key: null, model: null, token: 0 },
    p2: { key: null, model: null, token: 0 }
  };
  let disposed = false;

  function pixelRatio() {
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    return Math.min(window.devicePixelRatio || 1, coarse ? 1.25 : 1.5);
  }

  function resize() {
    const width = sourceCanvas.clientWidth || LOGICAL_W;
    const height = sourceCanvas.clientHeight || LOGICAL_H;
    const parent = arena.getBoundingClientRect();
    const rect = sourceCanvas.getBoundingClientRect();
    renderer.setPixelRatio(pixelRatio());
    renderer.setSize(width, height, false);
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.style.left = (rect.left - parent.left + sourceCanvas.clientLeft) + 'px';
    canvas.style.top = (rect.top - parent.top + sourceCanvas.clientTop) + 'px';
  }

  async function ensureModel(playerId, characterKey) {
    const slot = slots[playerId];
    if (!slot) return;
    if (slot.key === characterKey && slot.model) return;
    const castId = castIdFor(characterKey);
    const token = ++slot.token;
    if (slot.model) {
      scene.remove(slot.model.root);
      slot.model.dispose();
      slot.model = null;
    }
    slot.key = characterKey;
    if (!castId) return;
    const model = await buildArenaModel({ id: characterKey });
    if (disposed || token !== slot.token) {
      model.dispose();
      return;
    }
    const scale = FIGHTER_PX / Math.max(0.8, model.height);
    model.root.scale.setScalar(scale);
    scene.add(model.root);
    slot.model = model;
  }

  function place(model, fighter, snapshot) {
    const defeated = !snapshot.roundActive && snapshot.loserId === fighter.id;
    const celebrating = !snapshot.roundActive && snapshot.winnerId === fighter.id;
    const attack = defeated ? null : attackName(fighter);
    const duration = fighter.attackDuration || 1;
    const progress = attack ? Math.min(0.999, 1 - fighter.attackTimer / duration) : 0;
    model.animate(1 / 60, {
      hurt: fighter.hitFlash > 0 || defeated,
      attack,
      attackHand: fighter.id === 'p2' ? 'rear' : 'lead',
      attackProgress: progress,
      guarding: fighter.shielding && !defeated,
      airborne: fighter.y < snapshot.groundY - 1,
      moving: Math.abs(fighter.vx) > 0.15 && !attack,
      charging: !!fighter.projectile && fighter.attackTimer > 0
    });
    const root = model.root;
    root.position.set(fighter.x - LOGICAL_W / 2, LOGICAL_H / 2 - fighter.y, 0);
    // Arena Clash uses a 3/4 yaw. A side camera needs a profile so punches read left and right.
    root.rotation.y = fighter.facing >= 0 ? Math.PI / 2 : -Math.PI / 2;
    root.rotation.z = defeated ? (fighter.facing >= 0 ? -1.15 : 1.15) : 0;
    if (celebrating) root.position.y += 6;
  }

  return {
    canvas,
    resize,
    hasModel(playerId) {
      return !!slots[playerId]?.model;
    },
    async syncSelections(selections) {
      await Promise.all([
        ensureModel('p1', selections.p1),
        ensureModel('p2', selections.p2)
      ]);
    },
    render(snapshot) {
      if (disposed) return;
      resize();
      for (const fighter of snapshot.fighters) {
        const slot = slots[fighter.id];
        if (slot?.model && slot.key === fighter.characterKey) place(slot.model, fighter, snapshot);
        else if (slot?.model) slot.model.root.visible = false;
        if (slot?.model) slot.model.root.visible = slot.key === fighter.characterKey;
      }
      renderer.render(scene, camera);
    },
    dispose() {
      disposed = true;
      for (const slot of Object.values(slots)) {
        if (slot.model) {
          scene.remove(slot.model.root);
          slot.model.dispose();
          slot.model = null;
        }
      }
      renderer.dispose();
      canvas.remove();
    }
  };
}
