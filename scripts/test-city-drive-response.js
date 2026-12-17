import assert from 'node:assert/strict';
import { chassisSpring, createResolutionController, pedalResponse, steeringResponse } from '../js/city-drive-response.js';
import { computeCameraFollow } from '../js/city-driving-camera.js';

const step = 1 / 60;
const roll = chassisSpring();
assert.ok(roll.step(0.07, step) < 0.01);
for (let i = 0; i < 60; i++) roll.step(0.07, step);
assert.ok(Math.abs(roll.step(0.07, step) - 0.07) < 0.0001);
roll.reset();
assert.equal(roll.step(0, step), 0);
const launch = pedalResponse(0, true, step, 0.14);
assert.ok(launch > 0 && launch < 1);
assert.ok(pedalResponse(0, true, step, 0.075) > launch);
assert.equal(pedalResponse(launch, false, step, 0.14), 0);
assert.equal(pedalResponse(0.99, true, step, 0.14), 1);
assert.ok(steeringResponse(0, 1, 35, step) < steeringResponse(0, 1, 0, step));
assert.ok(steeringResponse(-1, 0, 20, step) > -1);

function approach(hz) {
  let steer = 1;
  let gap = 1;
  for (let i = 0; i < hz / 4; i++) {
    steer = steeringResponse(steer, 0, 20, 1 / hz);
    gap *= 1 - computeCameraFollow({
      camSnapT: 0, delta: 1 / hz, followRate: 6, liftGap: 1, openCalm: 0, hyperBlend: 0
    }).follow;
  }
  return [steer, gap];
}
approach(60).forEach((value, i) => assert.ok(Math.abs(value - approach(120)[i]) < 1e-9));

const desktop = createResolutionController(2, false);
const phone = createResolutionController(2, true);
assert.equal(desktop.sample(5000), null);
assert.equal(desktop.sample(80), null);
for (let i = 0; i < 400; i++) {
  desktop.sample(33);
  phone.sample(33);
}
assert.equal(desktop.ratio, 0.7);
assert.equal(phone.ratio, 1.6);
for (let i = 0; i < 6000; i++) desktop.sample(16);
assert.equal(desktop.ratio, 1.6);
console.log('test-city-drive-response: ok');
