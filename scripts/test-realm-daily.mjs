import assert from 'node:assert/strict';
import {dayNumber,challenges,record,takeReward} from '../js/realm-daily.js';
const start=dayNumber(new Date(2026,11,31,23,59));
assert.equal(dayNumber(new Date(2027,0,1)),start+1);
let p={flags:{}};
const seen=new Set();
for(let day=start;day<start+12;day++) {
  let xp=0;
  for(const [id,,goal] of challenges(day)) {
    seen.add(id);
    assert.equal(takeReward(p,id,day,day),0);
    for(let n=0;n<goal;n++) assert.ok(record(p,id,day));
    assert.equal(record(p,id,day),false);
    p=JSON.parse(JSON.stringify(p));
    xp+=takeReward(p,id,day,day);
    assert.equal(takeReward(p,id,day,day),0);
    assert.equal(takeReward(p,id,day,day+1),0);
  }
  assert.equal(xp,50);
}
assert.equal(seen.size,7);
console.log('12 days, all 7 tasks, rollover and duplicate prevention passed');
