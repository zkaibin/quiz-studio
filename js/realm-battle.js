// Embedded boss battles for Realm Quest — reuses Arena Clash combat stack.
import * as THREE from './vendor/three/three.module.min.js';
import {
  createFighter, disposeFighter, updateFighter, resolveCombat, updateCpu, resetFighter, MATCH, setArenaSfx
} from './arena-combat.js';
import { createArenaWorld } from './arena-world.js';
import { createArenaFx } from './arena-fx.js';
import { createArenaAudio } from './arena-audio.js';
import { preloadArenaVrm } from './arena-vrm.js';
import {
  buildPlayerFighterDef, playerUnlockedIds, bossFighter, bossUnlockedIds, getBoss
} from './realm-roster.js';

/**
 * Run a one-shot boss fight inside `hostEl`.
 * Resolves with { result: 'win'|'loss'|'draw'|'abort', bossId }.
 */
export async function runRealmBattle({
  hostEl,
  hud,
  bossId,
  avatar,
  onStatus
}) {
  const boss = getBoss(bossId);
  if (!boss) throw new Error(`Unknown boss ${bossId}`);

  await preloadArenaVrm();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  hostEl.innerHTML = '';
  hostEl.appendChild(renderer.domElement);

  const stageId = boss.biome === 'forest' ? 'dojo'
    : boss.biome === 'mountain' ? 'crater'
      : 'budokai';
  const world = createArenaWorld({ scene, renderer, stageId });
  const fx = createArenaFx({ scene });
  const audio = createArenaAudio();
  setArenaSfx(audio);
  audio.resume();
  audio.startCrowd();

  const playerDef = buildPlayerFighterDef(avatar);
  const foeDef = bossFighter(boss);

  const p1 = await createFighter({
    scene,
    fighterDef: playerDef,
    side: 'p1',
    unlockedIds: playerUnlockedIds(playerDef),
    control: 'human'
  });
  const p2 = await createFighter({
    scene,
    fighterId: foeDef.id,
    side: 'p2',
    unlockedIds: bossUnlockedIds(foeDef),
    control: 'cpu'
  });
  resetFighter(p1, 'p1');
  resetFighter(p2, 'p2');

  // Scale bosses from content (hpMul / difficulty) for live-ops tuning
  const hpMul = Number(boss.hpMul) > 0 ? Number(boss.hpMul) : 1;
  p2.maxHp = Math.round(p2.maxHp * hpMul);
  p2.hp = p2.maxHp;
  const cpuDifficulty = boss.difficulty || (boss.id === 'peak_echo' ? 'hard' : 'normal');

  const keys = Object.create(null);
  const onKeyDown = (e) => { keys[e.code] = true; };
  const onKeyUp = (e) => { keys[e.code] = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);

  function syncHumanInput(f) {
    f.input.left = !!(keys.KeyA || keys.ArrowLeft);
    f.input.right = !!(keys.KeyD || keys.ArrowRight);
    f.input.up = !!(keys.KeyW || keys.ArrowUp);
    f.input.down = !!(keys.KeyS || keys.ArrowDown);
    f.input.punch = !!keys.KeyJ;
    f.input.kick = !!keys.KeyK;
    f.input.skill1 = !!keys.KeyU;
    f.input.skill2 = !!keys.KeyI;
    f.input.special1 = !!keys.KeyO;
    f.input.special2 = !!keys.KeyP;
    f.input.guard = !!keys.KeyL || !!keys.ShiftLeft;
    f.input.axisX = (f.input.right ? 1 : 0) - (f.input.left ? 1 : 0);
    f.input.axisZ = (f.input.down ? 1 : 0) - (f.input.up ? 1 : 0);
  }

  function resize() {
    const w = hostEl.clientWidth || window.innerWidth;
    const h = hostEl.clientHeight || window.innerHeight;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }
  resize();
  window.addEventListener('resize', resize);

  if (hud) {
    hud.p1Name.textContent = playerDef.name;
    hud.p2Name.textContent = foeDef.name;
    hud.sub1.textContent = playerDef.specials?.[0] || 'Fighter';
    hud.sub2.textContent = foeDef.specials?.[0] || 'Boss';
    hud.root.hidden = false;
  }

  onStatus?.(`Fight! ${playerDef.name} vs ${foeDef.name}`);
  audio.fight();

  let timeLeft = MATCH.ROUND_TIME;
  let ended = null;
  let raf = 0;
  let last = performance.now();

  function paintHud() {
    if (!hud) return;
    const p1hp = Math.max(0, p1.hp / p1.maxHp);
    const p2hp = Math.max(0, p2.hp / p2.maxHp);
    const p1en = Math.max(0, p1.energy / p1.maxEnergy);
    const p2en = Math.max(0, p2.energy / p2.maxEnergy);
    hud.p1Hp.style.transform = `scaleX(${p1hp})`;
    hud.p2Hp.style.transform = `scaleX(${p2hp})`;
    hud.p1En.style.transform = `scaleX(${p1en})`;
    hud.p2En.style.transform = `scaleX(${p2en})`;
    hud.p1HpVal.textContent = Math.ceil(p1.hp);
    hud.p2HpVal.textContent = Math.ceil(p2.hp);
    hud.timer.textContent = String(Math.ceil(timeLeft));
  }

  function finish(result) {
    if (ended) return;
    ended = result;
    if (result === 'win') audio.victory();
    else if (result === 'loss') audio.defeat();
    else audio.ko();
  }

  const camMode = { dist: 14, height: 5.2 };

  function frame(now) {
    if (ended) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    timeLeft -= dt;

    syncHumanInput(p1);
    updateCpu(p2, p1, cpuDifficulty);
    updateFighter(p1, dt, world.bounds, true);
    updateFighter(p2, dt, world.bounds, true);
    resolveCombat(p1, p2, fx, dt);
    if (p1.alive && p2.alive) {
      p1.facing = p2.x >= p1.x ? 1 : -1;
      p2.facing = p1.x >= p2.x ? 1 : -1;
      p1.model?.setFacing?.(p1.facing);
      p2.model?.setFacing?.(p2.facing);
    }
    world.update?.(dt, performance.now() * 0.001);

    const midX = (p1.x + p2.x) * 0.5;
    const midY = (p1.y + p2.y) * 0.5 + 1.2;
    camera.position.set(midX, midY + camMode.height, camMode.dist);
    camera.lookAt(midX, midY, 0);

    paintHud();

    if (!p1.alive && !p2.alive) finish('draw');
    else if (!p2.alive) finish('win');
    else if (!p1.alive) finish('loss');
    else if (timeLeft <= 0) {
      if (p1.hp === p2.hp) finish('draw');
      else finish(p1.hp > p2.hp ? 'win' : 'loss');
    }

    renderer.render(scene, camera);
    if (!ended) raf = requestAnimationFrame(frame);
  }

  raf = requestAnimationFrame(frame);

  // Wait until ended
  await new Promise((resolve) => {
    const check = () => {
      if (ended) resolve();
      else requestAnimationFrame(check);
    };
    check();
  });

  cancelAnimationFrame(raf);
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('resize', resize);
  disposeFighter(p1, scene);
  disposeFighter(p2, scene);
  world.dispose?.();
  fx.dispose?.();
  audio.stopCrowd();
  audio.dispose();
  setArenaSfx(null);
  if (hud) hud.root.hidden = true;
  hostEl.innerHTML = '';
  renderer.dispose();

  return { result: ended || 'abort', bossId, foeName: foeDef.name };
}
