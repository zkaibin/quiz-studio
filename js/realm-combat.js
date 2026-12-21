// Native Realm Quest combat — simple, readable, independent from Arena Clash.
import {powerTick,damageFactor} from './realm-growth.js?paths105';
import * as THREE from './vendor/three/three.module.min.js';
import {loadModel} from './realm-cast.js?craft103';

const MAX_HP = 100;
const MAX_STAMINA = 100;

/** Screen and frustum facts for a fighter root. Used by the duel regression test. */
export function measureFighter(root, camera, width = 1280, height = 800) {
  const empty = {
    inScene: false, visible: false, meshes: 0, inFrustum: false, screenW: 0, screenH: 0
  };
  if (!root?.parent || !camera) return empty;
  root.updateWorldMatrix(true, true);
  let meshes = 0;
  root.traverse((obj) => {
    if ((obj.isMesh || obj.isSkinnedMesh) && obj.visible) meshes += 1;
  });
  const box = new THREE.Box3().setFromObject(root);
  if (box.isEmpty()) {
    return { ...empty, inScene: true, visible: !!root.visible, meshes };
  }
  camera.updateMatrixWorld(true);
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
  );
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let inFront = 0;
  for (const x of [box.min.x, box.max.x]) {
    for (const y of [box.min.y, box.max.y]) {
      for (const z of [box.min.z, box.max.z]) {
        const v = new THREE.Vector3(x, y, z).project(camera);
        if (v.z > 1) continue;
        inFront += 1;
        const sx = (v.x * 0.5 + 0.5) * width;
        const sy = (-v.y * 0.5 + 0.5) * height;
        minX = Math.min(minX, sx);
        maxX = Math.max(maxX, sx);
        minY = Math.min(minY, sy);
        maxY = Math.max(maxY, sy);
      }
    }
  }
  return {
    inScene: true,
    visible: !!root.visible && meshes > 0,
    meshes,
    inFrustum: frustum.intersectsBox(box) && inFront > 0,
    screenW: Number.isFinite(maxX) ? Math.max(0, maxX - minX) : 0,
    screenH: Number.isFinite(maxY) ? Math.max(0, maxY - minY) : 0
  };
}

export async function createCombatant({ scene, def, side = 'p1', control = 'human' }) {
  const model = await loadModel(def);
  scene.add(model.root);

  const combatant = {
    id: side,
    def,
    control,
    model,
    x: side === 'p1' ? -4.5 : 4.5,
    y: 0,
    z: 0,
    vx: 0,
    vy: 0,
    facing: side === 'p1' ? 1 : -1,
    hp: MAX_HP,
    stamina: MAX_STAMINA,
    maxHp: MAX_HP,
    maxStamina: MAX_STAMINA,
    guarding: false,
    airborne: false,
    attackTimer: 0,
    attackId: null,
    attackHit: false,
    cooldown: {},
    stun: 0,
    invuln: 0,
    alive: true,
    input: {
      left: false, right: false, up: false, down: false,
      punch: false, kick: false, special: false, dash: false, guard: false
    }
  };

  sync(combatant);
  return combatant;
}

function sync(c) {
  c.model.root.position.set(c.x, c.y, c.z);
  // Face along +X / -X for side-view duel
  c.model.root.rotation.y = c.facing >= 0 ? Math.PI / 2 : -Math.PI / 2;
}

export function disposeCombatant(c, scene) {
  scene.remove(c.model.root);
  c.model.dispose();
}

export function resetCombatant(c, side) {
  c.x = side === 'p1' ? -4.5 : 4.5;
  c.y = 0;
  c.z = 0;
  c.vx = 0;
  c.vy = 0;
  c.facing = side === 'p1' ? 1 : -1;
  c.hp = c.maxHp;
  c.stamina = c.maxStamina;
  c.guarding = false;
  c.airborne = false;
  c.attackTimer = 0;
  c.attackId = null;
  c.tactics = null;
  c.attackHit = false;
  c.cooldown = {};
  c.stun = 0;
  c.invuln = 0;
  c.alive = true;
  c.input = {
    left: false, right: false, up: false, down: false,
    punch: false, kick: false, special: false, dash: false, guard: false
  };
  sync(c);
}

function canAttack(c, id) {
  if (!c.alive || c.stun > 0 || c.attackTimer > 0) return false;
  if ((c.cooldown[id] || 0) > 0) return false;
  return true;
}

function startAttack(c, id) {
  if (!canAttack(c, id)) return false;
  const table = {
    punch: { duration: 0.28, cooldown: 0.32, stamina: 0 },
    kick: { duration: 0.36, cooldown: 0.48, stamina: 8 },
    dash: { duration: 0.3, cooldown: 0.85, stamina: 12 },
    special: { duration: 0.55, cooldown: c.skills?.includes('pulse')?1.4:1.8,
      stamina:c.skills?.includes('focus')?20:28 }
  };
  const skill = table[id];
  if (!skill) return false;
  if (c.stamina < skill.stamina) return false;
  c.stamina -= skill.stamina;
  c.attackId = id;
  if(id==='special') c.bolt=null;
  c.attackTimer = skill.duration;
  c.attackHit = false;
  c.cooldown[id] = skill.cooldown;
  c.guarding = false;
  c.model.setAnim(id);
  if (id === 'dash') c.vx = c.facing * 16;
  const foe = c.assistTarget;
  if (foe && id !== 'dash') {
    const dx = foe.x - c.x;
    const dist = Math.abs(dx);
    const facingThem = dist < 0.45 || Math.sign(dx || c.facing) === c.facing;
    if (dist < 4 && facingThem) c.x += c.facing * Math.min(0.5, Math.max(0.15, dist * 0.3));
  }
  return true;
}

function applyHit(attacker, defender, dmg, knock, lift = 0) {
  if (!defender.alive || defender.invuln > 0) return 0;
  let damage = dmg * damageFactor(attacker,attacker.attackId);
  attacker.counterTime=0;
  if (defender.guarding) {
    damage *= defender.skills?.includes('shield') ? .14 : .28;
    if (defender.skills?.includes('counter')) defender.counterTime=2;
    knock *= defender.skills?.includes('anchor') ? .175:.35;
  }
  defender.hp = Math.max(0, defender.hp - damage);
  defender.vx += Math.sign(defender.x - attacker.x || attacker.facing) * knock;
  defender.vy += lift;
  defender.stun = defender.guarding ? 0.12 : 0.32;
  defender.invuln = 0.18;
  defender.model.setAnim(defender.guarding ? 'guard' : 'hit');
  if (defender.hp <= 0) {
    defender.alive = false;
    defender.model.setAnim('hit');
  }
  return damage;
}

export function updateCombatant(c, dt, bounds) {
  // Timers
  c.attackTimer = Math.max(0, c.attackTimer - dt);
  c.stun = Math.max(0, c.stun - dt);
  powerTick(c,dt);
  c.invuln = Math.max(0, c.invuln - dt);
  for (const k of Object.keys(c.cooldown)) {
    c.cooldown[k] = Math.max(0, c.cooldown[k] - dt);
  }
  c.stamina = Math.min(c.maxStamina, c.stamina + dt * (c.recovery ?? 12));

  if (!c.alive) {
    sync(c);
    c.model.animate(dt, {});
    return;
  }

  c.guarding = !!(c.input.guard && c.attackTimer <= 0 && c.stun <= 0);

  if (c.stun <= 0 && c.attackTimer <= 0) {
    if (c.input.punch) startAttack(c, 'punch');
    else if (c.input.kick) startAttack(c, 'kick');
    else if (c.input.special) startAttack(c, 'special');
    else if (c.input.dash) startAttack(c, 'dash');
  }

  const move = (c.input.right ? 1 : 0) - (c.input.left ? 1 : 0);
  if (c.stun <= 0 && c.attackTimer <= 0 && !c.guarding) {
    if (!move) c.vx *= Math.exp(-16 * dt);
    c.vx += move * 55 * dt;
    c.vx = THREE.MathUtils.clamp(c.vx, -9, 9);
    if (move) c.facing = move;
  } else if (c.attackId !== 'dash' || c.attackTimer <= 0) {
    c.vx *= Math.max(0, 1 - 8 * dt);
  }

  if (!c.input.up) c.exhausted=false;
  if (c.input.up && !c.exhausted && !c.airborne && c.stun <= 0) {
    c.vy = 8.5;
    c.airborne = true;
  }

  // Holding lift catches a normal jump. Release or kick to dive.
  const diving=c.airborne && c.attackId==='kick' && c.attackTimer>0 && c.assistTarget?.y<c.y-.55;
  c.flying=c.input.up && c.airborne && c.y>1 && !diving && c.stun<=0 && !c.exhausted;
  if (c.flying) {
    const height=c.control==='cpu'?Math.min(3.4,c.assistTarget.y):3.4;
    c.vy=THREE.MathUtils.damp(c.vy,(height-c.y)*4,10,dt);
    c.stamina=Math.max(0,c.stamina-dt*((c.recovery??12)+(c.skills?.includes('glide')?8:12)));
    if(!c.stamina) c.exhausted=true;
  } else c.vy=diving?-10:c.vy-22*dt;
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  if (c.y <= 0) {
    c.y = 0;
    c.vy = 0;
    c.airborne = false;
  }

  const radius = bounds?.radius || 9;
  c.x = THREE.MathUtils.clamp(c.x, -radius, radius);

  const moving = Math.abs(c.vx) > 0.4 && c.attackTimer <= 0;
  c.model.animate(dt, {
    moving,
    sprint: Math.abs(c.vx) > 6,
    moveSpeed: Math.min(1, Math.abs(c.vx) / 9),
    airborne: c.airborne, flying:c.flying,
    guarding: c.guarding
  });
  c.model.setPower?.(!!(c.sunTime || (c.attackTimer>0 && c.attackId === 'special')));
  if (c.guarding) c.model.setAnim('guard');
  sync(c);
}

export function resolveRealmCombat(a, b, fx, dt) {
  const hits = [];
  // Melee windows
  for (const [atk, def] of [[a, b], [b, a]]) {
    if (!atk.attackId || atk.attackTimer <= 0 || atk.attackHit) continue;
    const id = atk.attackId;
    const progress = 1 - atk.attackTimer / (id === 'kick' ? 0.36 : id === 'special' ? 0.55 : id === 'dash' ? 0.3 : 0.28);
    if (progress < .25) continue;
    if(id==='special') {
      // Lock aim at release. Test the swept segment to include slow frames.
      const bolt=atk.bolt??={x:atk.x,y:atk.y+1,dir:atk.facing,travel:0};
      const previous=bolt.travel;
      if(previous>=11) continue;
      bolt.travel=Math.min(11,previous+dt*31);
      const along=(def.x-bolt.x)*bolt.dir;
      const contact=along>=previous-.5 && along<=bolt.travel+.5 && Math.abs(def.y+1-bolt.y)<1.12;
      fx?.blast?.(atk,bolt,contact || bolt.travel>=11);
      if(!contact) continue;
    } else {
      if(progress>.8) continue;
      const dx=def.x-atk.x;
      const reach=id==='kick'?2.4:id==='dash'?2.6:2;
      if(Math.sign(dx || atk.facing)!==atk.facing && Math.abs(dx)>.5) continue;
      if(Math.abs(dx)>reach || Math.abs(def.y-atk.y)>1.6) continue;
    }
    atk.attackHit = true;
    let dmg = id === 'kick' ? 14 : id === 'dash' ? 16 : id === 'special' ? 22 : 9;
    if (id==='special') dmg *= atk.blastBonus ?? 1;
    if (atk.control === 'cpu') dmg *= 0.6;
    const knock = id === 'special' ? 8 : id === 'dash' ? 7 : 4.5;
    const lift = id === 'kick' ? 5 : id === 'special' ? 3 : 1.5;
    const guarded = !!def.guarding;
    const dealt = applyHit(atk, def, dmg, knock, lift);
    fx?.flash?.(def.x, def.y + 1.1, atk.def?.visual?.aura || 0x38bdf8);
    fx?.spark?.(def.x, def.y + 1.1);
    if (dealt > 0) {
      fx?.number?.(def.x, def.y + 1.6, Math.round(dealt));
      hits.push({
        x: def.x, y: def.y + 1.5, dmg: dealt, victim: def.id, id,
        guarded, ko: !def.alive
      });
    }
  }

  // Face each other lightly
  if (a.alive && b.alive) {
    a.facing = b.x >= a.x ? 1 : -1;
    b.facing = a.x >= b.x ? 1 : -1;
  }
  return hits;
}

const patterns = {
  city_echo: {moves:['punch','kick','dash'], warning:.88, rest:1.1, title:'Phantom rush'},
  forest_echo: {moves:['kick','punch','special'], warning:.76, rest:.85, title:'Grove pulse'},
  gale_captain: {moves:['special','dash','kick','punch'],warning:.8,rest:.78,title:'Crosswind'},
  squall: {moves:['dash','punch','special','dash','kick'],warning:.61,rest:.48,title:'Squall'},
  tide_warden: {moves:['special','kick','dash','punch'], warning:.85, rest:.85, title:'Rising tide'},
  undertow: {moves:['dash','kick','special','kick'], warning:.62, rest:.54, title:'Undertow'},
  peak_echo: {moves:['dash','kick','special','punch'], warning:.62, rest:.65, title:'Summit storm'}
};

// The wind-up commits to one move. A hit interrupts it and opens a recovery window.
export function updateCombatCpu(cpu, foe, bossId, dt) {
  const undertow=bossId==='tide_warden' && cpu.hp<=cpu.maxHp*.5;
  const squall=bossId==='gale_captain' && cpu.hp<=cpu.maxHp*.4;
  const style = patterns[squall?'squall':undertow?'undertow':bossId] || patterns.city_echo;
  const state = cpu.tactics ??= {step:0, wait:0, wind:0, move:''};
  const input = cpu.input;
  for (const key in input) input[key]=false;
  if (!cpu.alive || cpu.stun>0) {
    state.wind=0;
    state.wait=.3;
    return '';
  }
  const dx = foe.x-cpu.x;
  const distance = Math.abs(dx);
  cpu.facing = dx>=0 ? 1 : -1;
  if (cpu.attackTimer>0) return '';
  if (state.wind>0) {
    state.wind-=dt;
    if (state.wind>0) {
      const name = state.move==='dash' || state.move==='special' ? style.title : state.move;
      const defense=state.move==='special'?'Fly or guard':state.move==='dash'?'Jump or guard':'Back up or guard';
      return name.toUpperCase()+' · '+defense+' · '+state.wind.toFixed(1)+'s';
    }
    input[state.move]=true;
    state.step++;
    state.wait = (squall || undertow || bossId==='peak_echo') && state.move==='dash' ? .12 : style.rest;
    return '';
  }
  state.wait=Math.max(0,state.wait-dt);
  if (state.wait>0 && distance<3) {
    input.guard=foe.attackTimer>0 && state.wait<style.rest*.55;
    if (bossId==='forest_echo' && distance<1.4) input[dx>0?'left':'right']=true;
    return input.guard ? 'Guarding' : '';
  }
  // Punish repeated retreats with a ranged move, but always warn before release.
  const move = distance>5 && style.moves.includes('special') && cpu.stamina>=30 &&
    !cpu.cooldown.special ? 'special' : style.moves[state.step % style.moves.length];
  if (distance > (move==='dash' ? 3.4 : move==='special' ? 7.5 : 1.75)) {
    input[dx>0?'right':'left']=true;
  } else if (!state.wait) {
    cpu.vx=0;
    state.move = cpu.stamina<30 || cpu.cooldown[move]>0 ? 'punch' : move;
    state.wind = style.warning;
    state.targetX=foe.x;
    state.targetY=foe.y;
  }
  return '';
}

// Only count a dodge when the player actually moved out of a committed attack.
export function evaded(cpu,player) {
  const plan=cpu.tactics;
  return !!plan && cpu.alive && player.alive && !cpu.attackHit && !cpu.stun &&
    !player.stun && !player.guarding && Math.hypot(player.x-plan.targetX,player.y-plan.targetY)>.9;
}

export function createBattleFx(scene) {
  const bolts=new Map();
  function blast(atk,bolt,done) {
    let group=bolts.get(atk);
    if(!group) {
      group=new THREE.Group();
      const shell=new THREE.Mesh(new THREE.SphereGeometry(.32,16,10),
        new THREE.MeshBasicMaterial({color:atk.id==='p1'?0x36ceff:0xff6335,transparent:true,opacity:.68,depthWrite:false}));
      const core=new THREE.Mesh(new THREE.SphereGeometry(.2,12,8),new THREE.MeshBasicMaterial({color:0xfffbe2}));
      shell.scale.x=2.6;
      shell.position.x=-.46;
      group.add(shell,core);
      scene.add(group);
      bolts.set(atk,group);
    }
    group.visible=!done;
    group.scale.x=bolt.dir;
    group.position.set(bolt.x+bolt.dir*bolt.travel,bolt.y,0);
  }
  const flashes = [];
  const sparks = [];

  function flash(x, y, color = 0xffe08a) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.35, 8, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85 })
    );
    mesh.position.set(x, y, 0);
    scene.add(mesh);
    flashes.push({ mesh, life: 0.18 });
  }

  function spark(x, y) {
    for (let i = 0; i < 6; i++) {
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.06, 4, 4),
        new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      );
      mesh.position.set(x, y, 0);
      scene.add(mesh);
      sparks.push({
        mesh,
        vx: (Math.random() - 0.5) * 6,
        vy: Math.random() * 5,
        life: 0.35 + Math.random() * 0.2
      });
    }
  }

  const numbers = [];
  function number(x, y, value) {
    const canvas = document.createElement('canvas');
    canvas.width = 160;
    canvas.height = 80;
    const ctx = canvas.getContext('2d');
    ctx.font = '800 56px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#7f1d1d';
    ctx.fillStyle = '#fff7ed';
    ctx.strokeText(String(value), 80, 58);
    ctx.fillText(String(value), 80, 58);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
      map: new THREE.CanvasTexture(canvas),
      transparent: true,
      depthTest: false
    }));
    sprite.position.set(x, y, 0.4);
    sprite.scale.set(1.4, 0.7, 1);
    scene.add(sprite);
    numbers.push({ sprite, life: 0.8 });
  }

  function update(dt) {
    for(const [atk,group] of bolts) {
      if(!atk.attackTimer || atk.attackId!=='special') group.visible=false;
    }
    for (let i = flashes.length - 1; i >= 0; i--) {
      const f = flashes[i];
      f.life -= dt;
      f.mesh.material.opacity = Math.max(0, f.life * 4);
      f.mesh.scale.multiplyScalar(1 + dt * 4);
      if (f.life <= 0) {
        scene.remove(f.mesh);
        f.mesh.geometry.dispose();
        f.mesh.material.dispose();
        flashes.splice(i, 1);
      }
    }
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      n.life -= dt;
      n.sprite.position.y += dt * 1.4;
      n.sprite.material.opacity = n.life > 0.4 ? 1 : Math.max(0, n.life / 0.4);
      if (n.life <= 0) {
        scene.remove(n.sprite);
        n.sprite.material.map?.dispose();
        n.sprite.material.dispose();
        numbers.splice(i, 1);
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.life -= dt;
      s.vy -= 12 * dt;
      s.mesh.position.x += s.vx * dt;
      s.mesh.position.y += s.vy * dt;
      if (s.life <= 0) {
        scene.remove(s.mesh);
        s.mesh.geometry.dispose();
        s.mesh.material.dispose();
        sparks.splice(i, 1);
      }
    }
  }

  function dispose() {
    for(const group of bolts.values()) {
      scene.remove(group);
      for(const mesh of group.children) {
        mesh.geometry.dispose();
        mesh.material.dispose();
      }
    }
    for(const {sprite} of numbers) {
      scene.remove(sprite);
      sprite.material.map.dispose();
      sprite.material.dispose();
    }
    for (const f of flashes) {
      scene.remove(f.mesh);
      f.mesh.geometry.dispose();
      f.mesh.material.dispose();
    }
    for (const s of sparks) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      s.mesh.material.dispose();
    }
    flashes.length = 0;
    sparks.length = 0;
  }

  return { blast, flash, spark, number, update, dispose };
}

export {createBattleStage} from './realm-arena.js?quay95';

export const REALM_MATCH = { ROUND_TIME: 90 };
