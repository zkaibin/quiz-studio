import {knockout} from './realm-finish.js';
import {createAura} from './realm-aura.js';
// Embedded boss battles for Realm Quest — native characters + combat.
import { applyGear } from './realm-shop.js?craft103';
import { practice } from './realm-drills.js';
import * as THREE from './vendor/three/three.module.min.js';
import {
  createCombatant, disposeCombatant, updateCombatant, resolveRealmCombat,
  updateCombatCpu, resetCombatant, createBattleFx, createBattleStage, REALM_MATCH,
  measureFighter, evaded
} from './realm-combat.js?chime116';
import { buildPlayerDef, getBoss, getBossDef } from './realm-roster.js?quay95';
import { sfx, unlockAudio } from './realm-audio.js?chime116';

/**
 * Run a one-shot boss fight inside `hostEl`.
 * Resolves with { result: 'win'|'loss'|'draw'|'abort', bossId }.
 */
export async function runRealmBattle({
  hostEl,
  hud,
  bossId,
  gear = [],
  skills = [],
  drillRank = null,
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
  playerDef.gear=gear;
  const drill = drillRank == null ? null : practice(drillRank);
  const foeDef = drill ? {...getBossDef(boss), name:'Coach', blurb:'Sun Court', castId:'lotus'} : getBossDef(boss);

  const [p1,p2] = await Promise.all([
    createCombatant({scene, def:playerDef, side:'p1', control:'human'}),
    createCombatant({scene, def:foeDef, side:'p2', control:'cpu'})
  ]);
  resetCombatant(p1, 'p1');
  p1.skills=skills;
  const solar=skills.includes('sun');
  const aura=createAura(scene,solar);
  applyGear(p1,gear);
  if(skills.includes('wind')) p1.stamina=p1.maxStamina+=20;
  resetCombatant(p2, 'p2');

  if (drill) { p1.x=-.85; p2.x=.85; }
  const hpMul = Number(boss.hpMul) > 0 ? Number(boss.hpMul) : 1;
  p2.maxHp = Math.round(p2.maxHp * hpMul);
  p2.hp = p2.maxHp;


  const keys = Object.create(null);
  const taps = new Set();
  const onKeyDown = (e) => {
    keys[e.code] = true;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  };
  const onKeyUp = (e) => { keys[e.code] = false; };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  unlockAudio();

  const touchMap = [
    ['battle-fly','Space'],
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
      btn.setPointerCapture(e.pointerId);
      keys[code] = true;
      taps.add(code);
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

  const release=()=>{
    taps.clear();
    for(const code in keys) keys[code]=false;
  };
  window.addEventListener('blur',release);
  touchCleanups.push(()=>window.removeEventListener('blur',release));

  function syncHuman(f) {
    f.input.left = !!(keys.KeyA || keys.ArrowLeft);
    f.input.right = !!(keys.KeyD || keys.ArrowRight);
    f.input.up = taps.has("Space") || !!(keys.KeyW || keys.ArrowUp || keys.Space);
    f.input.down = !!(keys.KeyS || keys.ArrowDown);
    f.input.punch = taps.has("KeyJ") || !!keys.KeyJ;
    f.input.kick = taps.has("KeyK") || !!keys.KeyK;
    f.input.dash = !!keys.KeyI || !!keys.KeyL;
    f.input.special = taps.has("KeyO") || !!keys.KeyO || !!keys.KeyP;
    f.input.dawn = taps.has("KeyG") || !!keys.KeyG;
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

  if (!drill) onStatus?.(`Fight! ${playerDef.name} vs ${foeDef.name}`);

  const debug = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');
  if (debug) {
    window.__battleDebug = {
      scene,
      camera,
      get p1() { return p1; },
      get p2() { return p2; },
      measure() {
        const w = hostEl.clientWidth || 1280;
        const h = hostEl.clientHeight || 800;
        return {
          p1: { ...measureFighter(p1.model.root, camera, w, h), kind: p1.model.kind, facing: p1.facing },
          p2: { ...measureFighter(p2.model.root, camera, w, h), kind: p2.model.kind, facing: p2.facing, hp: p2.hp, maxHp: p2.maxHp }
        };
      }
    };
  }

  const coach = document.getElementById('fight-coach');
  const cue = document.getElementById('fight-cue');
  const leave = document.getElementById('end-drill');
  coach.hidden = !drill;
  leave.hidden = !drill;
  leave.onclick = () => finish('abort');
  let timeLeft = REALM_MATCH.ROUND_TIME;
  let ended = null;
  let raf = 0;
  let last = performance.now();
  let hitStop = 0;
  let shakePx = 0;
  let shakePhase = 0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let reaction='', reactionTime=0;
  const prevAttack = { p1: null, p2: null };

  function strikeKind(fighter) {
    if (fighter.attackId === 'kick') {
      if (fighter.airborne && fighter.assistTarget?.y < fighter.y - 0.55) return 'diving';
      fighter._kickN = (fighter._kickN || 0) + 1;
      return fighter._kickN % 2 ? 'frontkick' : 'roundhouse';
    }
    if (fighter.attackId === 'punch') {
      fighter._punchN = (fighter._punchN || 0) + 1;
      return fighter._punchN % 2 ? 'jab' : 'cross';
    }
    return fighter.attackId;
  }

  function playHitCue(hit) {
    const taken = hit.victim === 'p1';
    if (hit.guarded) sfx.block({ taken });
    else if (hit.ko) sfx.ko({ taken });
    else if (taken) sfx.hurt({ id: hit.id, dmg: hit.dmg });
    else sfx.hit({ id: hit.id, dmg: hit.dmg, crit: (hit.dmg || 0) >= 18 });
  }

  function paintHud() {
    if (!hud) return;
    hud.p1Hp.style.transform = `scaleX(${Math.max(0, p1.hp / p1.maxHp)})`;
    hud.p2Hp.style.transform = `scaleX(${Math.max(0, p2.hp / p2.maxHp)})`;
    hud.p1En.style.transform = `scaleX(${Math.max(0, p1.stamina / p1.maxStamina)})`;
    hud.p2En.style.transform = `scaleX(${Math.max(0, p2.stamina / p2.maxStamina)})`;
    hud.p1HpVal.textContent = Math.ceil(p1.hp);
    hud.p2HpVal.textContent = Math.ceil(p2.hp);
    document.getElementById('form-status').textContent = p1.counterTime ? 'Reversal!' :
      p1.sunTime ? (solar?'Solar ':'Dawn ')+Math.ceil(p1.sunTime)+'s' :
      p1.sunCooldown ? 'Wait '+Math.ceil(p1.sunCooldown)+'s' : solar?'Solar ready':'Dawn ready';
    hud.timer.textContent = String(Math.ceil(timeLeft));
  }

  function finish(result) {
    if (ended) return;
    ended = result;
    if (result === 'win') p1.model.setAnim('victory');
  }

  function showBattleDamage(text) {
    const host = document.querySelector('.realm-game') || document.body;
    const el = document.createElement('div');
    el.className = 'pop-float hit-pop';
    el.textContent = text;
    host.appendChild(el);
    setTimeout(() => el.remove(), 700);
  }

  function frame(now) {
    if (ended) return;
    const wallMs = Math.max(0, now - last);
    const realDt = Math.min(0.05, wallMs / 1000);
    last = now;
    timeLeft -= realDt;
    const freeze = Math.min(realDt, hitStop);
    hitStop = Math.max(0, hitStop - freeze);
    const dt = realDt - freeze;

    syncHuman(p1);
    taps.clear();
    p1.assistTarget = p2;
    p2.assistTarget = p1;
    const winding=p2.tactics?.wind>0;
    const striking=p2.attackTimer>0;
    reactionTime=Math.max(0,reactionTime-dt);
    if (drill) drill.drive(p2,p1,dt);
    else if (dt > 0) {
      const message = updateCombatCpu(p2, p1, bossId, dt);
      if (!winding && p2.tactics?.wind>0) sfx.warning(p2.tactics.move==='special');
      cue.textContent = message || (reactionTime>0 ? reaction : '');
      coach.hidden = !cue.textContent;
    }
    if (!drill) p2.input.up=p1.y>1.35 && !p2.guarding;
    updateCombatant(p1, dt, stage.bounds);
    aura.update(p1);
    updateCombatant(p2, dt, stage.bounds);
    for (const fighter of [p1, p2]) {
      if (fighter.attackId && fighter.attackTimer > 0 && fighter.attackId !== prevAttack[fighter.id]) {
        sfx.swing(strikeKind(fighter));
      }
      prevAttack[fighter.id] = fighter.attackTimer > 0 ? fighter.attackId : null;
    }
    const hits = resolveRealmCombat(p1, p2, fx, dt) || [];
    if (drill) {
      for (const hit of hits) drill.contact(hit,p1.guarding);
      cue.textContent = drill.cue;
      if (drill.complete) finish('win');
    }
    if (!drill) {
      const received=hits.find(h=>h.victim===p1.id);
      if(received || (striking && !p2.attackTimer && evaded(p2,p1))) {
        reaction=received ? (received.guarded?'Blocked':'') : 'Dodged';
        reactionTime=.55;
      }
    }
    if (hits.length) {
      hitStop = 0.065;
      if (!reduced.matches && wallMs <= 100) shakePx = Math.max(shakePx, 4);
      const dealt = Math.round(hits.reduce((sum, hit) => sum + (hit.dmg || 0), 0));
      if (dealt > 0) showBattleDamage(`-${dealt}`);
      for (const hit of hits) playHitCue(hit);
    }
    fx.update(realDt);

    const midX = (p1.x + p2.x) * 0.5;
    const midY = Math.max(p1.y, p2.y) * 0.5 + 1.3;
    let jx = 0;
    let jy = 0;
    if (!reduced.matches && wallMs <= 100 && shakePx > 0.15) {
      shakePhase += realDt * 8 * Math.PI * 2;
      const dist = 13.5;
      const viewH = Math.max(1, hostEl.clientHeight || 800);
      const worldPerPx = (2 * dist * Math.tan((camera.fov * Math.PI / 180) / 2)) / viewH;
      const amp = shakePx * worldPerPx;
      jx = Math.sin(shakePhase) * amp;
      jy = Math.cos(shakePhase) * amp * 0.35;
      shakePx *= Math.exp(-6 * realDt);
    } else if (wallMs > 100) {
      shakePx = 0;
    }
    const distance = Math.max(8, (Math.max(p1.y,p2.y)+3.8)/.62, (Math.abs(p1.x-p2.x)+2.4)/(camera.aspect*.72));
    stage.update(realDt,distance);
    camera.position.set(midX + jx, midY + 2.2 + jy, distance);
    camera.lookAt(midX, midY, 0);

    paintHud();

    if (!p1.alive && !p2.alive) finish('draw');
    else if (!p2.alive) finish('win');
    else if (!p1.alive) finish('loss');
    else if (timeLeft <= 0) {
      if (drill) finish('abort');
      else if (p1.hp === p2.hp) finish('draw');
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

  coach.hidden = true;
  leave.onclick = null;
  cancelAnimationFrame(raf);
  if (debug && window.__battleDebug?.scene === scene) window.__battleDebug = null;
  window.removeEventListener('keydown', onKeyDown);
  window.removeEventListener('keyup', onKeyUp);
  window.removeEventListener('resize', resize);
  touchCleanups.forEach((fn) => fn());
  if (battleTouch) battleTouch.hidden = true;
  if(!drill && ended==='win' && !p2.alive && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if(hud) hud.root.hidden=true;
    const hint=document.getElementById('battle-hint');
    if(hint) hint.hidden=true;
    p1.sunTime=0;
    aura.update(p1);
    await knockout({winner:p1,loser:p2,scene,camera,renderer,stage,fx});
  }
  disposeCombatant(p1, scene);
  disposeCombatant(p2, scene);
  stage.dispose();
  fx.dispose();
  aura.dispose();
  if (hud) hud.root.hidden = true;
  hostEl.replaceChildren();
  renderer.dispose();

  return { result: ended || 'abort', bossId, foeName: foeDef.name };
}
