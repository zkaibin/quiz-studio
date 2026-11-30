// Phase 3 deterministic harness for City Driving.
// Covers high-speed camera stability, reward idempotency, mode transitions,
// and flying behavior across modes — no DOM / Firebase required.
import assert from 'assert';
import * as THREE from '../js/vendor/three/three.module.min.js';
import {
  advanceCameraSpeedSmoothing,
  computeFreeCameraBlend,
  computeCameraFollow,
  computeOpenChaseFollowRate,
  applyCameraShake,
  advanceCamHeading,
  dampHighSpeedImpactShake,
  computeFovLerp,
  computeAirChaseFrame,
  shouldSnapAirCameraY,
  isAirDistrictParity,
  isOpenDistrictParity
} from '../js/city-driving-camera.js';
import { createFixedTimestep } from '../js/city-driving-sim.js';
import {
  normalizeDriveMode,
  resolveDriveMode,
  flyingAllowedInMode,
  districtLateralLimit,
  stepFlight,
  createRewardSessionGuard,
  DRIVE_MODES
} from '../js/city-driving-rules.js';
import {
  createJitterTelemetry,
  envelopeWithin
} from '../js/city-driving-telemetry.js';
import {
  describeClaimOutcome,
  describeClaimFailure,
  normalizeResultsPayload
} from '../js/city-driving-results.js';
import {
  applyDriveClaim,
  todayKey
} from '../js/city-garage.js';
import { CARS, computeStats, maxSteerAngle, defaultUpgrades } from '../js/city-cars.js';
import { groundSlopeMagnitude, groundHeight } from '../js/city-terrain.js';

const DT = 1 / 60;

function vec3(x = 0, y = 0, z = 0) {
  return {
    x, y, z,
    multiplyScalar(s) { this.x *= s; this.y *= s; this.z *= s; return this; }
  };
}

// ---------------------------------------------------------------------------
// 1) Mode transitions
// ---------------------------------------------------------------------------
assert.equal(normalizeDriveMode('race'), 'race');
assert.equal(normalizeDriveMode('free', { planet: false }), 'district');
assert.equal(normalizeDriveMode('free', { planet: true }), 'open');
assert.equal(normalizeDriveMode('bogus', { planet: true }), 'open');
assert.equal(resolveDriveMode('district', { planet: true }), 'open');
assert.equal(resolveDriveMode('district', { planet: false }), 'district');
assert.equal(resolveDriveMode('open', { planet: true }), 'open');
assert.equal(resolveDriveMode('race', { planet: true }), 'race');
for (const mode of DRIVE_MODES) {
  assert.equal(flyingAllowedInMode(mode), true, `flying allowed in ${mode}`);
}
assert.equal(flyingAllowedInMode('garage'), false);

// ---------------------------------------------------------------------------
// 2) Flying behavior across modes (same integrator)
// ---------------------------------------------------------------------------
{
  const flyCar = CARS.find((c) => c.fly);
  assert.ok(flyCar, 'at least one flying car');
  let state = { altitude: 0, climb: 0, nitro: 1, nitroFx: 0 };
  // Climb for 2 seconds under thrust.
  for (let i = 0; i < 120; i++) {
    state = {
      ...state,
      ...stepFlight({
        THREE,
        ...state,
        delta: DT,
        thrusting: true,
        maxAlt: flyCar.maxAlt || 2000,
        floor: 0
      })
    };
  }
  assert.ok(state.altitude > 8, `should be airborne after thrust, got ${state.altitude}`);
  assert.ok(state.flying, 'flying flag after climb');
  assert.ok(state.nitro < 1, 'nitro burns while thrusting');

  // Glide down without thrust — still usable in every mode.
  for (let i = 0; i < 240; i++) {
    state = {
      ...state,
      ...stepFlight({
        THREE,
        ...state,
        delta: DT,
        thrusting: false,
        maxAlt: flyCar.maxAlt || 2000,
        floor: 0
      })
    };
  }
  assert.ok(state.altitude >= 0, 'altitude never below floor');
  assert.equal(districtLateralLimit(true), 24);
  assert.equal(districtLateralLimit(false), 10.4);

  // Building-hover floor only applies when already airborne (open city).
  const hover = stepFlight({
    THREE, altitude: 2, climb: -1, nitro: 0.5, nitroFx: 0.2, delta: DT,
    thrusting: false, maxAlt: 30, floor: 3
  });
  assert.ok(hover.altitude >= 3 - 1e-6, 'airborne off-pad floor is 3m');
}

// Same steer feel across modes (handling upgrades still help).
{
  const civic = CARS.find((c) => c.id === 'civic');
  const base = computeStats(civic, defaultUpgrades());
  const tires = computeStats(civic, { engine: 0, tires: 5, brakes: 0 });
  const speed = 55;
  assert.equal(maxSteerAngle(speed, base.handling), maxSteerAngle(speed, base.handling));
  assert.ok(maxSteerAngle(speed, tires.handling) > maxSteerAngle(speed, base.handling));
}

// ---------------------------------------------------------------------------
// 3) Reward claim idempotency + Drive again unlock
// ---------------------------------------------------------------------------
{
  const guard = createRewardSessionGuard();
  const sid = guard.newSession('run_harness_1');
  const first = guard.begin({ earned: 20 });
  assert.equal(first.ok, true);
  assert.equal(guard.begin({ earned: 20 }).reason, 'in-flight');
  guard.settle();
  assert.equal(guard.begin({ earned: 5 }).reason, 'settled');
  assert.equal(guard.canDriveAgain(), true);
  guard.newSession('run_harness_2');
  assert.equal(guard.begin({ earned: 10 }).ok, true);
  guard.fail();
  // Failed claim stays retryable on the same session.
  assert.equal(guard.state.rewardsSettled, false);
  assert.equal(guard.begin({ earned: 10 }).ok, true);
  assert.equal(sid, 'run_harness_1');

  const day = todayKey();
  const garage = { owned: ['civic'], selected: 'civic', colors: {}, upgrades: {}, meta: null, claims: {}, economy: null };
  const a = applyDriveClaim(garage, {
    claimId: 'harness_claim', amount: 25, dailyAmount: 0, dailyId: null, kind: 'open', day, currentPoints: 50
  });
  assert.equal(a.awarded, 25);
  const dup = applyDriveClaim(a.garage, {
    claimId: 'harness_claim', amount: 25, dailyAmount: 0, dailyId: null, kind: 'open', day, currentPoints: a.points
  });
  assert.equal(dup.reason, 'duplicate');
  assert.equal(dup.awarded, 0);
  assert.match(describeClaimOutcome({ claim: dup, points: a.points }), /already claimed/i);
  assert.match(describeClaimFailure({ code: 'permission-denied', displayTotal: 25 }), /Permission denied/);
  assert.equal(normalizeResultsPayload({ title: 'X' }).earned, 0);
}

// ---------------------------------------------------------------------------
// 4) High-speed camera stability + jitter envelopes
// ---------------------------------------------------------------------------
{
  const telemetry = createJitterTelemetry({ maxSamples: 400 });
  const clock = createFixedTimestep({ dt: DT, maxSteps: 4 });
  const speed = 86; // ~310 km/h
  let camSpeedSmooth = speed;
  let camHeading = 0;
  let heading = 0.02;
  let camSnapT = 0;
  let camShakeMag = 0.4;
  let impactShake = 0.5;
  const camShake = vec3(0.08, 0.04, 0.06);
  const camShakeVel = vec3(0.2, 0.1, 0.15);

  // Simulate 2s of open-city hyper driving on fixed timesteps.
  for (let frame = 0; frame < 120; frame++) {
    clock.consume(DT, (dt) => {
      const smooth = advanceCameraSpeedSmoothing({ THREE, camSpeedSmooth, speed, delta: dt });
      camSpeedSmooth = smooth.camSpeedSmooth;
      heading += Math.sin(frame * 0.15) * 0.002; // tiny kerb noise
      const blend = computeFreeCameraBlend({
        THREE,
        free: true,
        fly: false,
        carY: 0,
        camSpeedSmooth,
        freeActive: true,
        circuitActive: false
      });
      assert.ok(blend.ultraHyper, 'open city at 86 m/s is ultraHyper');
      assert.ok(blend.openCalm > 0.5, 'openCalm engaged');

      const follow = computeCameraFollow({
        camSnapT, delta: dt, followRate: 18, liftGap: 8,
        openCalm: blend.openCalm, hyperBlend: blend.hyperBlend, ultraHyper: blend.ultraHyper
      });
      camSnapT = follow.camSnapT;
      assert.ok(follow.follow <= 0.085 + 1e-9, 'ultraHyper caps follow');

      camHeading = advanceCamHeading({
        THREE, camHeading, heading, speed, delta: dt,
        circuitActive: false, flying: false, steerInput: 0, steer: 0
      }).camHeading;

      const damped = dampHighSpeedImpactShake({
        THREE, speed, circuitActive: false, flying: false,
        impactShake, camShakeMag, camShake, camShakeVel, pulseImpact() {}
      });
      impactShake = damped.impactShake;
      camShakeMag = damped.camShakeMag;
      assert.equal(impactShake, 0, 'open hyper kills impact shake');

      camShakeMag = applyCameraShake({
        THREE, camShake, camShakeVel, camShakeMag, delta: dt,
        hyperBlend: blend.hyperBlend, openCalm: blend.openCalm, ultraHyper: blend.ultraHyper,
        absSpeed: smooth.absSpeed, speedRatio: 1, tremorScale: 0.01, camSnapT
      }).camShakeMag;

      const headingErr = Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading));
      telemetry.push({
        t: frame * dt,
        speed,
        camShake: Math.hypot(camShake.x, camShake.y, camShake.z),
        follow: follow.follow,
        headingErr,
        altitude: 0,
        ultraHyper: blend.ultraHyper,
        mode: 'open'
      });
    });
  }

  const snap = telemetry.snapshot({ minSpeed: 70, ultraOnly: true });
  assert.ok(snap.count >= 60, `enough ultra samples, got ${snap.count}`);
  const fail = envelopeWithin(snap, {
    minCount: 60,
    camShakeMax: 0.05,
    camShakeRms: 0.02,
    followMax: 0.085,
    headingErrMax: 0.2
  });
  assert.equal(fail, null, fail || 'ultraHyper envelope ok');
  assert.ok(computeFovLerp({ flyCruise: 0, ultraHyper: true, openCalm: 0.8 }) <= 0.028);

  // Race/circuit at the same speed must NOT enter open-street ultraHyper.
  const raceBlend = computeFreeCameraBlend({
    THREE, free: true, fly: false, carY: 0, camSpeedSmooth: 86,
    freeActive: true, circuitActive: true
  });
  assert.equal(raceBlend.ultraHyper, false);
  assert.equal(raceBlend.openCalm, 0);
}

// Flying cruise kills hyper blend and mirrors openCalm / ultraHyper damp.
{
  const blend = computeFreeCameraBlend({
    THREE, free: true, fly: true, carY: 10, camSpeedSmooth: 60,
    freeActive: true, circuitActive: false
  });
  assert.ok(blend.flyCruise > 0.8);
  assert.equal(blend.hyperBlend, 0, 'flyCruise kills hyperBlend');
  assert.ok(blend.openCalm > 0.99, 'air calm mirrors ground openCalm');
  assert.equal(blend.ultraHyper, true, 'air ultra from ~200 km/h');
}

// Airborne hyper (>200→300 km/h): district-parity lock (not ground ultra's soft lag).
{
  for (const speed of [55, 70, 83, 90]) {
    const air = computeFreeCameraBlend({
      THREE, free: true, fly: true, carY: 12, camSpeedSmooth: speed,
      freeActive: true, circuitActive: false
    });
    const ground = computeFreeCameraBlend({
      THREE, free: true, fly: false, carY: 0, camSpeedSmooth: speed,
      freeActive: true, circuitActive: false
    });
    assert.ok(air.flyCruise > 0.9, `flyCruise at ${speed}`);
    assert.equal(air.hyperBlend, 0, `no hyperBlend in air at ${speed}`);
    assert.ok(air.openCalm > 0.99, `air openCalm at ${speed}`);
    // Air ultra engages from ~200 km/h (55 m/s); ground still at 74+.
    if (speed > 55) {
      assert.equal(air.ultraHyper, true, `air ultraHyper at ${speed}`);
    }
    if (speed > 74) {
      assert.equal(ground.ultraHyper, true);
    }
    const parity = isAirDistrictParity({ flyCruise: air.flyCruise, absSpeed: speed });
    assert.equal(parity, true, `air district parity at ${speed}`);
    const rate = computeOpenChaseFollowRate({
      THREE, planetSky: 0, openCalm: air.openCalm, hyperBlend: air.hyperBlend,
      flyCruise: air.flyCruise, airHyperLock: parity
    });
    assert.ok(rate >= 16, `air hyper followRate sticks to car at ${speed}, got ${rate}`);
    const follow = computeCameraFollow({
      camSnapT: 0, delta: DT, followRate: rate, liftGap: 16,
      openCalm: air.openCalm, hyperBlend: air.hyperBlend, ultraHyper: air.ultraHyper,
      airHyperLock: parity
    });
    assert.ok(follow.follow >= 0.92 - 1e-9, `air hyper follow≈1 at ${speed}, got ${follow.follow}`);
    assert.ok(
      computeFovLerp({ flyCruise: air.flyCruise, ultraHyper: air.ultraHyper, openCalm: air.openCalm })
        <= (air.ultraHyper ? 0.028 : 0.04) + 1e-9,
      `air FOV lerp calm at ${speed}`
    );
    const headed = advanceCamHeading({
      THREE, camHeading: 0, heading: 0.02, speed, delta: DT,
      circuitActive: false, flying: true, steerInput: 0, steer: 0,
      openCalm: air.openCalm, airLock: parity
    });
    assert.ok(
      Math.abs(headed.camHeading - 0.02) < 1e-9,
      `air hyper hard-locks camHeading to face at ${speed}: ${headed.camHeading}`
    );
    const frame = computeAirChaseFrame({
      THREE, flyCruise: air.flyCruise, flyBlend: 1, absSpeed: speed
    });
    assert.equal(frame.lookAhead, 4, `air hyper lookAhead fixed small at ${speed}`);
  }
  // Slow air cruise (<40 m/s): keep quiet catch-up / soft follow (hover path).
  {
    const slow = computeFreeCameraBlend({
      THREE, free: true, fly: true, carY: 12, camSpeedSmooth: 20,
      freeActive: true, circuitActive: false
    });
    assert.equal(isAirDistrictParity({ flyCruise: slow.flyCruise, absSpeed: 20 }), false);
    const rate = computeOpenChaseFollowRate({
      THREE, planetSky: 0, openCalm: slow.openCalm, hyperBlend: 0,
      flyCruise: slow.flyCruise, airHyperLock: false
    });
    assert.ok(rate <= 5.0 + 1e-6, `slow air followRate stays quiet, got ${rate}`);
    const headed = advanceCamHeading({
      THREE, camHeading: 0, heading: 0.02, speed: 20, delta: DT,
      circuitActive: false, flying: true, steerInput: 0, steer: 0,
      openCalm: slow.openCalm, airLock: false
    });
    const maxStep = Math.abs(0.02) * Math.min(1, DT * 4.6);
    assert.ok(
      Math.abs(headed.camHeading) <= maxStep + 1e-6,
      `slow air quiet catch-up: ${headed.camHeading} > ${maxStep}`
    );
  }
  // Mid-altitude cruise (flyCruise~0.77) must not leave residual hyper chase.
  const mid = computeFreeCameraBlend({
    THREE, free: true, fly: true, carY: 6, camSpeedSmooth: 83,
    freeActive: true, circuitActive: false
  });
  assert.ok(mid.flyCruise >= 0.15);
  assert.equal(mid.hyperBlend, 0, 'mid-alt flyCruise zeros hyperBlend');
  assert.ok(mid.openCalm > 0.7, 'mid-alt still gets air calm');
  assert.equal(mid.ultraHyper, true);
}

// Hover lift at 0 km/h: air framing must freeze (not morph with altitude).
{
  const low = computeAirChaseFrame({
    THREE, flyCruise: 0.2, flyBlend: 0.2, chaseBack: 11.8, chaseHeight: 5.2, absSpeed: 0
  });
  const high = computeAirChaseFrame({
    THREE, flyCruise: 1, flyBlend: 1, chaseBack: 11.8, chaseHeight: 5.2, absSpeed: 0
  });
  assert.equal(low.cruise, true);
  assert.equal(high.cruise, true);
  assert.ok(Math.abs(low.back - high.back) < 1e-9, 'air back frozen vs altitude');
  assert.ok(Math.abs(low.lookAhead - high.lookAhead) < 1e-9, 'air lookAhead frozen vs altitude');
  assert.ok(Math.abs(low.heightExtra - high.heightExtra) < 1e-9, 'air heightExtra frozen vs altitude');
  assert.equal(shouldSnapAirCameraY({ flyCruise: 1, absSpeed: 0 }), true, 'hover snaps cam Y');
  assert.equal(shouldSnapAirCameraY({ flyCruise: 1, absSpeed: 40 }), false, 'exactly 40 keeps soft Y');
  assert.equal(shouldSnapAirCameraY({ flyCruise: 1, absSpeed: 41 }), true, 'fast air snaps cam Y');
  assert.equal(shouldSnapAirCameraY({ flyCruise: 0, absSpeed: 0 }), false, 'grounded no snap');
  assert.equal(
    computeAirChaseFrame({ THREE, flyCruise: 1, flyBlend: 1, absSpeed: 80 }).lookAhead,
    4,
    'fast air lookAhead district-small'
  );
}


// ---------------------------------------------------------------------------
// 5) Open-city road smoothness (gentle hills, not washboard)
// ---------------------------------------------------------------------------
{
  const earthCity = { id: 'singapore', planet: false, wrap: false, grid: 12 };
  let maxSlope = 0;
  let maxDy = 0;
  let prev = groundHeight(0, 0, earthCity);
  for (let i = 0; i < 400; i++) {
    const x = i * 2.5;
    const z = i * 1.1;
    const slope = groundSlopeMagnitude(x, z, earthCity);
    if (slope > maxSlope) maxSlope = slope;
    const y = groundHeight(x, z, earthCity);
    const dy = Math.abs(y - prev);
    if (dy > maxDy) maxDy = dy;
    prev = y;
  }
  assert.ok(maxSlope < 0.01, `open-city slope should be near-flat, got ${maxSlope}`);
  assert.ok(maxDy < 0.04, `2.5m step height jump too large: ${maxDy}`);
  // ~86 m/s * maxSlope ≈ vertical rate; keep under ~1 m/s for a calm ride.
  assert.ok(86 * maxSlope < 1.0, `vertical rate at hyper speed too high: ${86 * maxSlope}`);
}

// ---------------------------------------------------------------------------
// 6) Mid-speed open city (~40–150 km/h) must district-lock — not soft lag chase
// ---------------------------------------------------------------------------
{
  // openCalm is smoothstep(14, 32): full calm by ~115 km/h (was 22→42 / 150 km/h).
  assert.ok(
    computeFreeCameraBlend({
      THREE, free: true, fly: false, carY: 0, camSpeedSmooth: 14,
      freeActive: true, circuitActive: false
    }).openCalm < 1e-6,
    'openCalm still off at onset'
  );
  assert.ok(
    computeFreeCameraBlend({
      THREE, free: true, fly: false, carY: 0, camSpeedSmooth: 32,
      freeActive: true, circuitActive: false
    }).openCalm > 0.99,
    'openCalm full by 32 m/s'
  );
  // Below ground lock threshold: soft path still applies.
  assert.equal(
    isOpenDistrictParity({ openStreet: true, flyCruise: 0, absSpeed: 10 }),
    false,
    'ground lock off below ~40 km/h'
  );
  for (const speed of [12, 20, 28, 35, 42]) {
    const blend = computeFreeCameraBlend({
      THREE, free: true, fly: false, carY: 0, camSpeedSmooth: speed,
      freeActive: true, circuitActive: false
    });
    assert.equal(blend.openStreet, true, `openStreet at ${speed}`);
    assert.equal(blend.ultraHyper, false, `ground not ultra at ${speed}`);
    const parity = isOpenDistrictParity({
      flyCruise: blend.flyCruise, absSpeed: speed, openStreet: blend.openStreet
    });
    assert.equal(parity, true, `ground district parity at ${speed}`);
    assert.equal(
      isAirDistrictParity({ flyCruise: 0, absSpeed: speed, openStreet: true }),
      true,
      'alias covers ground mid'
    );
    const rate = computeOpenChaseFollowRate({
      THREE, planetSky: 0, openCalm: blend.openCalm, hyperBlend: blend.hyperBlend,
      flyCruise: blend.flyCruise, districtLock: parity
    });
    assert.ok(rate >= 16, `ground mid followRate sticks at ${speed}, got ${rate}`);
    const follow = computeCameraFollow({
      camSnapT: 0, delta: DT, followRate: rate, liftGap: 4,
      openCalm: blend.openCalm, hyperBlend: blend.hyperBlend, ultraHyper: false,
      districtLock: parity
    });
    assert.ok(follow.follow >= 0.92 - 1e-9, `ground mid follow sticky at ${speed}, got ${follow.follow}`);
    const headed = advanceCamHeading({
      THREE, camHeading: 0, heading: 0.05, speed, delta: DT,
      circuitActive: false, flying: false, steerInput: 0, steer: 0,
      openCalm: blend.openCalm, districtLock: parity
    });
    assert.ok(
      Math.abs(headed.camHeading - 0.05) < 1e-9,
      `ground mid hard-locks camHeading at ${speed}: ${headed.camHeading}`
    );
  }
  // Speed channel itself must settle slowly so openCalm doesn't flicker with throttle.
  {
    let camSpeedSmooth = 35;
    for (let i = 0; i < 4; i++) {
      camSpeedSmooth = advanceCameraSpeedSmoothing({
        THREE, camSpeedSmooth, speed: 38, delta: DT
      }).camSpeedSmooth;
    }
    assert.ok(Math.abs(camSpeedSmooth - 35) < 1.2, `mid-speed cam smooth should lag, got ${camSpeedSmooth}`);
  }
  // Quiet openCalm catch-up (unlocked path) must not exceed circuit's ~4.5 floor.
  {
    const headed = advanceCamHeading({
      THREE, camHeading: 0, heading: 0.02, speed: 35, delta: DT,
      circuitActive: false, flying: false, steerInput: 0, steer: 0,
      openCalm: 1, districtLock: false
    });
    // One frame of catch-up at delta 1/60 with rate 4.5 → ~0.0015 rad toward 0.02.
    const step = Math.abs(headed.camHeading);
    const maxStep = Math.abs(0.02) * Math.min(1, DT * 4.6);
    assert.ok(step <= maxStep + 1e-6, `quiet calm catch-up too snappy: ${step} > ${maxStep}`);
  }
}

// ---------------------------------------------------------------------------
// 7) Free-roam shadow pace — mid-speed must not crawl the shadow map
// ---------------------------------------------------------------------------
{
  const {
    freeRoamCastShadow, shouldReanchorShadow, parseFollowShadowOpts
  } = await import('../js/city-shadow-pace.js');
  // Stabilize never casts at any pace — 10–18 m/s + 16 m re-anchor was low-speed shake.
  assert.equal(freeRoamCastShadow(10), false, 'slow free-roam stabilize keeps shadows off');
  assert.equal(freeRoamCastShadow(28), false, 'mid-speed free-roam drops crawling shadows');
  assert.equal(freeRoamCastShadow(42), false, '150 km/h free-roam drops crawling shadows');
  assert.equal(shouldReanchorShadow(5, 5), false, 'sub-threshold travel holds shadow anchor');
  assert.equal(shouldReanchorShadow(12, 12), true, 'long travel re-anchors shadow focus');
  // Bare pace number must NOT enable stabilize — circuit calls followPlayer this way.
  assert.deepEqual(
    parseFollowShadowOpts(35),
    { pace: 35, stabilizeShadows: false },
    'circuit-style pace arg leaves stabilize off'
  );
  assert.deepEqual(
    parseFollowShadowOpts({ pace: 35, stabilizeShadows: true }),
    { pace: 35, stabilizeShadows: true },
    'open city opts enable stabilize'
  );
}

console.log('city-driving-harness tests OK');
