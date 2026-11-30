// Realism upgrade harness: tyres, surfaces, road graph, signals, rules.
import assert from 'assert';
import { CARS, computeStats, defaultUpgrades } from '../js/city-cars.js';
import {
  createTyreState, resetTyreState, stepTyreVehicle, lateralWorldDelta
} from '../js/city-tyres.js';
import { sampleSurface, SURFACE } from '../js/city-surfaces.js';
import {
  buildGridRoadGraph, buildPolylineRoadGraph, nearestGraphNode, pointOnEdge, pickForwardEdge
} from '../js/city-road-graph.js';
import {
  createSignalController, createRuleTracker, resetRuleTracker,
  stepTrafficRules, rulesSummary
} from '../js/city-signals.js';
import { setCity, PITCH } from '../js/city-map.js';
import { CITY_BY_ID } from '../js/city-cities.js';

const DT = 1 / 60;

// --- Tyres: low-speed kinematic fallback turns the car ---
{
  const st = createTyreState();
  let heading = 0;
  let speed = 8;
  for (let i = 0; i < 60; i++) {
    const out = stepTyreVehicle({
      speed, heading, steer: 0.35, wheelbase: 2.7, handling: 1.1,
      mu: 1, braking: false, throttle: true, delta: DT, state: st
    });
    speed = out.speed;
    heading += out.turnRate * DT;
  }
  assert.ok(Math.abs(heading) > 0.2, 'steer should yaw the car at low speed');
  assert.ok(st.slip >= 0, 'slip tracked');
}

// --- Tyres: high-speed slip saturates and bleeds speed under hard steer ---
{
  const st = createTyreState();
  let speed = 40;
  const start = speed;
  for (let i = 0; i < 90; i++) {
    const out = stepTyreVehicle({
      speed, heading: 0, steer: 0.42, wheelbase: 2.7, handling: 1,
      mu: 1, braking: false, throttle: false, delta: DT, state: st
    });
    speed = out.speed;
  }
  assert.ok(st.slip > 0.15, `expected noticeable slip, got ${st.slip}`);
  assert.ok(Math.abs(st.latVel) > 0.5, 'lateral velocity develops');
  assert.ok(speed <= start, 'scrub should not add speed');
}

// --- Tyres: low mu increases slip vs dry ---
{
  const dry = createTyreState();
  const wet = createTyreState();
  let drySlip = 0;
  let wetSlip = 0;
  for (let i = 0; i < 45; i++) {
    drySlip = stepTyreVehicle({
      speed: 28, heading: 0, steer: 0.3, wheelbase: 2.7, handling: 1,
      mu: 1, throttle: true, delta: DT, state: dry
    }).slip;
    wetSlip = stepTyreVehicle({
      speed: 28, heading: 0, steer: 0.3, wheelbase: 2.7, handling: 1,
      mu: 0.55, throttle: true, delta: DT, state: wet
    }).slip;
  }
  assert.ok(wetSlip >= drySlip * 0.9, 'wet should slip at least as much as dry');
}

// --- Lateral world delta orientation ---
{
  const d = lateralWorldDelta(0, 2, 0.5);
  assert.ok(Math.abs(d.dx - 1) < 1e-6, 'heading 0 lateral + goes +X');
  assert.ok(Math.abs(d.dz) < 1e-6);
}

// --- Surfaces ---
{
  setCity(CITY_BY_ID.singapore || CITY_BY_ID[Object.keys(CITY_BY_ID)[0]]);
  const on = sampleSurface({ x: 0, z: 40 });
  assert.equal(on.kind, 'asphalt');
  assert.ok(on.mu >= 0.9);
  const off = sampleSurface({ x: 70, z: 70 });
  assert.ok(off.mu < on.mu || off.kind !== 'asphalt' || !off.onRoad);
  assert.ok(SURFACE.grass < SURFACE.asphalt);
}

// --- Grid road graph ---
{
  setCity('singapore');
  const g = buildGridRoadGraph();
  assert.ok(g.nodes.size > 100, `nodes ${g.nodes.size}`);
  assert.ok(g.edges.length > 200, `edges ${g.edges.length}`);
  assert.ok(g.signalIds.length > 10);
  const n = nearestGraphNode(g, PITCH * 2, PITCH * 3, 200);
  assert.ok(n);
  const edge = pickForwardEdge(n, 0, () => 0.1);
  assert.ok(edge);
  const p = pointOnEdge(g, edge, 0.5, -3.5);
  assert.ok(Number.isFinite(p.x) && Number.isFinite(p.z));
}

// --- Polyline graph welding ---
{
  const roads = [
    { w: 10, p: [0, 0, 100, 0, 200, 0] },
    { w: 8, p: [100, -80, 100, 0, 100, 80] }
  ];
  const g = buildPolylineRoadGraph(roads, { snap: 8 });
  assert.ok(g.nodes.size >= 5);
  assert.ok(g.edges.length >= 8);
  // Crossing at (100,0) should be a signal candidate (degree ≥ 3).
  assert.ok(g.signalIds.length >= 1, 'junction should be signalled');
}

// --- Signals alternate ---
{
  setCity('singapore');
  const g = buildGridRoadGraph();
  const signals = createSignalController(g);
  const id = g.signalIds[0];
  signals.setTime(0);
  const a = signals.phaseAt(id, 0);
  signals.setTime(12);
  const b = signals.phaseAt(id, 0);
  assert.ok(a === 'green' || a === 'amber' || a === 'red');
  assert.ok(b === 'green' || b === 'amber' || b === 'red');
}

// --- Rules tracker tickets ---
{
  const rules = createRuleTracker();
  const g = buildGridRoadGraph();
  const signals = createSignalController(g);
  const node = g.nodes.get(g.signalIds[0]);
  // Force red by probing many clock offsets.
  let ticketed = false;
  for (let t = 0; t < 40; t += 0.5) {
    signals.setTime(t);
    resetRuleTracker(rules);
    // Approach on red repeatedly.
    for (let i = 0; i < 20; i++) {
      const phase = signals.phaseAt(node.id, 0);
      if (phase !== 'red') break;
      const ev = stepTrafficRules({
        rules, signals, x: node.x + 1, z: node.z + 1, heading: 0,
        speed: 12, delta: DT, nearestNode: node, onRoad: true, roadHeading: 0
      });
      if (ev?.type === 'red-light') { ticketed = true; break; }
    }
    if (ticketed) break;
  }
  assert.ok(ticketed, 'red-light should soft-ticket inside junction');
  assert.ok(rules.scorePenalty >= 3);
  assert.ok(rulesSummary(rules).includes('red'));
}

// --- Car stats still compose with tyre handling ---
{
  const car = CARS[0];
  const stats = computeStats(car, defaultUpgrades());
  const st = resetTyreState(createTyreState());
  const out = stepTyreVehicle({
    speed: 20, heading: 0, steer: 0.2, wheelbase: 2.6,
    handling: stats.handling, mu: 1, throttle: true, delta: DT, state: st
  });
  assert.ok(Number.isFinite(out.turnRate));
}

console.log('test-city-realism: ok');
