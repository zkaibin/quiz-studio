// Unit checks for Phase 2 fixed-timestep + spatial cache helpers.
import assert from 'assert';
import {
  createFixedTimestep,
  createSpatialQueryCache,
  DEFAULT_SIM_DT, ROAD_MAX_STEPS, roadFrame, measuredTravel
} from '../js/city-driving-sim.js';

const clock = createFixedTimestep({ dt: 1 / 60, maxSteps: 4 });
let hits = 0;
let { steps, alpha } = clock.consume(1 / 60, () => { hits += 1; });
assert.equal(steps, 1, 'one full frame at 60Hz yields one step');
assert.ok(alpha >= 0 && alpha < 1, 'alpha in [0,1)');
assert.equal(hits, 1);

hits = 0;
({ steps } = clock.consume(1 / 120, () => { hits += 1; }));
assert.equal(steps, 0, 'half frame accumulates without stepping');
assert.equal(hits, 0);
({ steps } = clock.consume(1 / 120, () => { hits += 1; }));
assert.equal(steps, 1, 'second half frame completes the step');
assert.equal(hits, 1);

hits = 0;
({ steps } = clock.consume(0.05, () => { hits += 1; }));
assert.equal(steps, 3, '0.05s capped frame runs three 60Hz steps');
assert.equal(hits, 3);

hits = 0;
({ steps } = clock.consume(1.0, () => { hits += 1; }));
assert.equal(steps, 4, 'spiral-of-death capped at maxSteps');
assert.equal(hits, 4);

clock.reset();
assert.equal(clock.accumulator, 0);
assert.equal(DEFAULT_SIM_DT, 1 / 60);

const cache = createSpatialQueryCache({ quantum: 0.25 });
let calls = 0;
const project = cache.wrap((x, z) => {
  calls += 1;
  return { x, z, dist: Math.hypot(x, z) };
});
const a = project(10.01, 20.02);
const b = project(10.10, 20.10); // same 0.25m bucket
assert.equal(a, b, 'nearby queries reuse cached hit');
assert.equal(calls, 1, 'first bucket computed once');
const c = project(11.0, 20.0);
assert.notEqual(a, c);
assert.equal(calls, 2, 'new bucket computes again');
cache.beginFrame();
assert.equal(cache.size, 0, 'beginFrame clears cache');
project(10.01, 20.02);
assert.equal(calls, 3, 'after clear, same point recomputes');

console.log('city-driving-sim tests OK');

// A road kilometre takes 40 s at 90 km/h regardless of display cadence.
for (const fps of [5, 10, 15, 24, 30, 60, 90, 120, 144]) {
  const sim = createFixedTimestep({ maxSteps: ROAD_MAX_STEPS });
  let metres = 0;
  for (let i = 0; i < 40 * fps; i++) {
    const { delta, rate } = roadFrame(1000 / fps, sim.dt, ROAD_MAX_STEPS);
    assert.equal(rate, 1);
    sim.consume(delta, dt => { metres += measuredTravel(25 * dt, dt, 25, 60); });
  }
  assert.ok(Math.abs(metres - 1000) < 1e-6, fps + ' fps: ' + metres);
}
const stall = roadFrame(500, DEFAULT_SIM_DT, ROAD_MAX_STEPS);
assert.equal(stall.delta, 0.2);
assert.equal(stall.rate, 0.4);
assert.equal(measuredTravel(0, DEFAULT_SIM_DT, 25, 60), 0);
assert.equal(measuredTravel(0.25, DEFAULT_SIM_DT, -15, 60), 0.25);
assert.equal(measuredTravel(5000, DEFAULT_SIM_DT, 30, 60), 0.5);
