import assert from 'node:assert/strict';
import {resolveCombat,setArenaSfx} from '../js/arena-combat.js';
import {ladderFor} from '../js/arena-ladder.js';
import {FIGHTERS,getSkill} from '../js/arena-roster.js';

for (const fighter of FIGHTERS) {
  const opponents = new Set([fighter.id]);
  for (const level of ['easy','normal','hard']) {
    const round = ladderFor(fighter.id);
    assert.equal(round.difficulty,level);
    assert.equal(round.rival.id,ladderFor(fighter.id).rival.id);
    opponents.add(round.rival.id);
    round.advance();
  }
  assert.equal(opponents.size,4);
  assert.equal(ladderFor(fighter.id).stage,0);
  assert(ladderFor(fighter.id).badge);
}
function strike(fps,move,guarding,z) {
  const duration=getSkill(move).duration;
  const a={id:'p1',alive:true,x:-0.8,y:0,z:0,facing:1,attackId:move,def:FIGHTERS[0],loadout:{},energy:0};
  const b={id:'p2',alive:true,x:0.8,y:0,z,hp:100,vy:0,guarding,loadout:{hasGuard:true}};
  let flashes=0, hits=0, blocks=0;
  const fx={emitFlash(){flashes++},emitSparks(){},update(){}};
  setArenaSfx({hit(){hits++},block(){blocks++}});
  for(let i=0;i<duration*fps;i++){
    a.attackTimer=duration-i/fps;
    b.invuln=0;
    resolveCombat(a,b,fx,1/fps);
    if(i/fps<duration*.3-1e-8) assert.equal(b.hp,100);
  }
  assert.equal(flashes,z?0:1);
  assert.equal(blocks,guarding&&!z?1:0);
  assert.equal(hits,!guarding&&!z?1:0);
  return 100-b.hp;
}
for(const move of ['punch','kick','uppercut','dash']){
  for(const fps of [30,60]){
    const damage=strike(fps,move,false,0);
    assert.equal(damage,getSkill(move).damage);
    assert(strike(fps,move,true,0)<damage);
    assert.equal(strike(fps,move,false,3),0);
  }
}

for (const z of [0,3]) {
  const target={id:'p2',alive:true,x:0,y:0,z,hp:100,vy:0,loadout:{}};
  const shot={owner:'p1',radius:.4,damage:15,kind:'beam',mesh:{position:{x:0,y:1,z:0}}};
  const attacker={id:'p1',x:-4,y:0,z:0,facing:1,def:FIGHTERS[0],loadout:{}};
  let flashes=0;
  const fx={emitFlash(){flashes++},emitSparks(){},update(dt,hit){hit(shot)}};
  for(let i=0;i<2;i++) resolveCombat(attacker,target,fx,1/30);
  assert.equal(target.hp,z?100:85);
  assert.equal(flashes,z?0:1);
}
console.log('Arena strikes, projectiles, blocks, sidesteps and ladder progression passed');
