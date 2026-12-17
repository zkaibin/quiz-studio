import assert from 'node:assert/strict';
import {setCity,currentCity,isFreeDrivable,infoAt} from '../js/city-map.js';
import {coastRoad,coastLength,coastPose,coastalStart,exits} from '../js/city-coast.js';
for(const id of ['singapore','newyork','tokyo','shanghai','london','dubai']){
  setCity(id);
  for(const start of ['port','bridge','hills','tunnel']){
    const p=coastalStart(start,currentCity());
    assert(isFreeDrivable(p.x,p.z));
    assert.match(infoAt(p.x,p.z).district,/Coast/);
  }
  for(const i of exits) for(let z=0;z>=-180;z--) assert(isFreeDrivable(i*140,z),[id,i,z].join());
}
for(let s=0;s<coastLength;s+=2){
  for(const lane of [-10,-4,4,10]){
    const p=coastPose(s,lane);
    assert(isFreeDrivable(p.x,p.z));
    assert(Math.abs(coastRoad(p.x,p.z).height-p.y)<0.1);
  }
}
assert.equal(coastRoad(1300,-400).height,16);
assert(!isFreeDrivable(1200,-300));
assert(!isFreeDrivable(1850,-305));
assert(isFreeDrivable(1745,-326));
console.log('Coast starts, joins, four lanes and service plaza OK');
