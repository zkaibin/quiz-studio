// Embedded boss battles for Realm Quest — native characters + combat.
import * as THREE from './vendor/three/three.module.min.js';
import {
  createCombatant, disposeCombatant, updateCombatant, resolveRealmCombat,
  updateCombatCpu, resetCombatant, createBattleFx, createBattleStage, REALM_MATCH
} from './realm-combat.js';
import { buildPlayerDef, getBoss, getBossDef } from './realm-roster.js';
import { sfx, unlockAudio } from './realm-audio.js';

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

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  hostEl.replaceChildren();
  hostEl.appendChild(renderer.domElement);

  const stage = createBattleStage(scene, boss.biome || 'city');
  const fx = createBattleFx(scene);

  const playerDef = buildPlayerDef(avatar);
  const foeDef = getBossDef(boss);

  const p1 = createCombatant({ scene, def: playerDef, side: 'p1', control: 'human' });
  const p2 = createCombatant({ scene, def: foeDef, side: 'p2', control: 'cpu' });
  resetCombatant(p1, 'p1');
  resetCombatant(p2, 'p2');

  const hpMul = Number(boss.hpMul) > 0 ? Number(boss.hpMul) : 1;
  p2.maxHp = Math.round(p2.maxHp * hpMul);
  p2.hp = p2.maxHp;
  const cpuDifficulty = boss.difficulty || 'normal';

  const keys = Object.create(null);
  const onKeyDown = (e) => {
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };
  const onKeyUp = (e) => { keys[e.code] = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  unlockAudio();

  const touchMap = [
    ['battle-punch', 'KeyJ'],
    ['battle-kick', 'KeyK'],
    ['battle-special', 'KeyO'],
    ['battle-dawn', 'KeyG'],
    ['battle-guard', 'ShiftLeft']
  ];
  const touchCleanups = [];
  const battleTouch = document.getElementById('battle-touch');
  if (battleTouch) battleTouch.hidden = false;
  for (const [id, code] of touchMap) {
    const btn = document.getElementById(id);
    if (!btn) continue;
    const down = (e) => {
      e.preventDefault();
      e.stopPropagation();
      keys[code] = true;
      unlockAudio();
    };
    const up = (e) => {
      e?.preventDefault?.();
      keys[code] = false;
    };
    btn.addEventListener('pointerdown', down);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
    touchCleanups.push(() => {
      btn.removeEventListener('pointerdown', down);
      btn.removeEventListener('pointerup', up);
      btn.removeEventListener('pointercancel', up);
    });
  }

  function syncHuman(f) {
    f.input.left = !!(keys.KeyA || keys.ArrowLeft);
    f.input.right = !!(keys.KeyD || keys.ArrowRight);
    f.input.up = !!(keys.KeyW || keys.ArrowUp || keys.Space);
    f.input.down = !!(keys.KeyS || keys.ArrowDown);
    f.input.punch = !!keys.KeyJ;
    f.input.kick = !!keys.KeyK;
    f.input.dash = !!keys.KeyI || !!keys.KeyL;
    f.input.special = !!keys.KeyO || !!keys.KeyP;
    f.input.dawn = !!keys.KeyG;
    f.input.guard = !!keys.KeyU || !!keys.ShiftLeft || !!keys.ShiftRight;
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
    hud.sub1.textContent = playerDef.blurb || 'Traveler';
    hud.sub2.textContent = foeDef.blurb || 'Boss';
    hud.root.hidden = false;
  }

  onStatus?.(`Fight! ${playerDef.name} vs ${foeDef.name}`);

  let timeLeft = REALM_MATCH.ROUND_TIME;
  let ended = null;
  let raf = 0;
  let last = performance.now();
  let hitStop = 0;
  let shake = 0;
  let prevAttack = null;

  function paintHud() {
    if (!hud) return;
    hud.p1Hp.style.transform = `scaleX(${Math.max(0, p1.hp / p1.maxHp)})`;
    hud.p2Hp.style.transform = `scaleX(${Math.max(0, p2.hp / p2.maxHp)})`;
    hud.p1En.style.transform = `scaleX(${Math.max(0, p1.stamina / p1.maxStamina)})`;
    hud.p2En.style.transform = `scaleX(${Math.max(0, p2.stamina / p2.maxStamina)})`;
    hud.p1HpVal.textContent = Math.ceil(p1.hp);
    hud.p2HpVal.textContent = Math.ceil(p2.hp);
    hud.timer.textContent = String(Math.ceil(timeLeft));
  }

  function finish(result) {
    if (ended) return;
    ended = result;
    if (result === 'win') p1.model.setAnim('victory');
  }

  function frame(now) {
    if (ended) return;
    const realDt = Math.min(0.05, (now - last) / 1000);
    last = now;
    timeLeft -= realDt;
    if (hitStop > 0) hitStop = Math.max(0, hitStop - realDt);
    const dt = hitStop > 0 ? 0 : realDt;

    syncHuman(p1);
    p1.assistTarget = p2;
    p2.assistTarget = p1;
    if (dt > 0) updateCombatCpu(p2, p1, cpuDifficulty);
    updateCombatant(p1, dt, stage.bounds);
    updateCombatant(p2, dt, stage.bounds);
    if (p1.attackId && p1.attackTimer > 0 && p1.attackId !== prevAttack) sfx.swing();
    prevAttack = p1.attackTimer > 0 ? p1.attackId : null;
    const hits = resolveRealmCombat(p1, p2, fx, dt) || [];
    if (hits.length) {
      hitStop = 0.07;
      shake = 0.28;
      sfx.hit();
    }
    fx.update(realDt);

    const midX = (p1.x + p2.x) * 0.5;
    const midY = Math.max(p1.y, p2.y) * 0.5 + 1.3;
    const jx = (Math.random() - 0.5) * shake;
    const jy = (Math.random() - 0.5) * shake;
    shake *= Math.max(0, 1 - realDt * 8);
    camera.position.set(midX + jx, midY + 4.8 + jy, 13.5);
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
  touchCleanups.forEach((fn) => fn());
  if (battleTouch) battleTouch.hidden = true;
  disposeCombatant(p1, scene);
  disposeCombatant(p2, scene);
  stage.dispose();
  fx.dispose();
  if (hud) hud.root.hidden = true;
  hostEl.replaceChildren();
  renderer.dispose();

  return { result: ended || 'abort', bossId, foeName: foeDef.name };
}
