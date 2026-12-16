import assert from 'node:assert/strict';
import {practice,drills} from '../js/realm-drills.js';
for(const [rank,steps] of drills.entries()){
  const drill=practice(rank);
  const coach={input:{},x:1};
  drill.contact({victim:'p1'},false);
  assert.equal(drill.complete,false);
  for(const id of steps) {
    drill.drive(coach,{x:0},.3);
    drill.contact({id,victim:id==='guard'?'p1':'p2'},id==='guard');
  }
  assert.ok(drill.complete);
}
const late=practice(0);
late.contact({id:'punch',victim:'p2'});
late.drive({input:{},x:0},{x:1},3);
late.contact({id:'kick',victim:'p2'});
assert.ok(!late.complete);
