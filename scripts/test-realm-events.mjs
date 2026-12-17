import assert from 'node:assert/strict';
import * as T from '../js/vendor/three/three.module.min.js';
import {encounters} from '../js/realm-events.js';
globalThis.matchMedia=()=>({matches:false});
globalThis.document={hidden:false};
const random=Math.random;
for(const chase of [true,false]){
  const world={root:new T.Group(),groundY:()=>0,rooms:{}};
  const p=new T.Vector3(0,0,-2),hud={},rewards=[];
  const event=encounters(world,hud,()=>{},xp=>rewards.push(xp));
  Math.random=()=>chase?.1:.9;
  event.toggle(p);
  Math.random=random;
  event.update(.01,p);
  world.rooms.active=true;
  event.update(65,p);
  world.rooms.active=false;
  event.update(.01,p);
  for(const n of world.root.children[0].children) if(n.visible) {
    p.copy(n.position);
    event.update(.01,p);
  }
  const btn={};
  event.menu(btn,p);
  assert.ok(btn.disabled);
  assert.deepEqual(rewards,[chase?10:15]);
  event.update(65,p);
  event.menu(btn,p);
  assert.ok(!btn.disabled);
  event.toggle(p);
  event.update(61,p);
  assert.equal(rewards.length,1);
}
console.log('Both events, pause, expiry, cooldown passed');
