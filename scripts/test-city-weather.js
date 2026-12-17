import assert from 'node:assert/strict';
import { skyState } from '../js/city-weather.js';

for (const night of [true,false]) {
  const route = skyState('route','clear',5,night);
  assert.equal(route.light, Number(!night));
  assert.equal(route.rain,0);
}
for (const [t,brightness] of [[0,1],[60,0.5],[120,0],[180,0.5],[240,1]]) {
  const sky = skyState('cycle','rain',t,false);
  assert.ok(Math.abs(sky.light-brightness) < 1e-6);
  assert.equal(sky.rain,1);
}
assert.equal(skyState('night','showers',0).rain,1);
assert.equal(skyState('day','showers',36).rain,0);
assert.equal(skyState('dusk','clear',0).dusk,1);
let prev = skyState('cycle','showers',0);
for (let t=0; t<=240; t+=0.25) {
  const next = skyState('cycle','showers',t);
  for (const k of ['light','rain','dusk']) {
    assert.ok(next[k] >= 0 && next[k] <= 1);
    assert.ok(Math.abs(next[k]-prev[k]) < 0.05);
  }
  prev = next;
}
console.log('test-city-weather: ok');
