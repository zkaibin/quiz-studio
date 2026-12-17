// Camera dynamics helpers for City Driving.
// Kept pure so city-driving.js can orchestrate mode state while this module
// handles smoothing / blend math / filtered signal channels.

export function advanceCameraSpeedSmoothing({ THREE, camSpeedSmooth, speed, delta }) {
  const absSpeed = Math.abs(speed);
  // Match openCalm onset (~50 km/h) so FOV/calm don't hunt with throttle micro-jitter.
  const camSmoothRate = absSpeed > 14 ? 1.15 : 2.4;
  const next = THREE.MathUtils.lerp(camSpeedSmooth, absSpeed, Math.min(1, delta * camSmoothRate));
  return { absSpeed, camSpeedSmooth: next };
}

export function computeFreeCameraBlend({
  THREE, free, fly, carY, camSpeedSmooth, freeActive, circuitActive
}) {
  const flyCruise = free && fly && carY > 1.5 ? THREE.MathUtils.smoothstep(carY, 1.5, 8) : 0;
  // Once airborne cruise engages, kill hyperBlend entirely — residual hyper still punched
  // FOV / lookAhead / followRate while openCalm+ultraHyper were gated off by flyCruise.
  // District never has hyperBlend chase offsets (free:false); open air must match that calm.
  const rawHyper = free ? THREE.MathUtils.smoothstep(camSpeedSmooth, 35, 70) : 0;
  const hyperBlend = flyCruise >= 0.15 ? 0 : rawHyper * (1 - flyCruise * 0.88);
  const openStreet = free && freeActive && !circuitActive && flyCruise < 0.15;
  // Full calm by ~115 km/h (32 m/s) on the ground.
  const speedCalm = THREE.MathUtils.smoothstep(camSpeedSmooth, 14, 32);
  // Airborne: openStreet is false — mirror openCalm via flyCruise so air gets the damp envelope.
  const openCalm = openStreet
    ? speedCalm
    : (free && freeActive && !circuitActive && flyCruise >= 0.15
      ? Math.max(speedCalm, flyCruise)
      : 0);
  // Ground ultra at ~266 km/h; air engages earlier (~200 km/h) — shake was worst 200→300+.
  const ultraHyper = free && freeActive && !circuitActive && (
    (openStreet && camSpeedSmooth > 74)
    || (flyCruise >= 0.15 && camSpeedSmooth > 55)
  );
  return { flyCruise, hyperBlend, openStreet, openCalm, ultraHyper };
}

/**
 * Open-city chase parity with district drive calm.
 * District uses aim=face + fixed targetZ (world scrolls). Free mode chases world XZ,
 * so once moving we hard-lock heading, stick follow, and avoid soft lag sway.
 * Air: lock above ~40 m/s. Ground open-street: lock above ~11 m/s (~40 km/h) so the
 * whole <150 km/h band matches district — openCalm alone left residual yaw→chase sway.
 */
export function isOpenDistrictParity({
  flyCruise = 0,
  absSpeed = 0,
  openStreet = false,
  airSpeedMin = 40,
  groundSpeedMin = 11
} = {}) {
  const sp = Math.abs(absSpeed);
  if (flyCruise >= 0.15 && sp > airSpeedMin) return true;
  if (openStreet && flyCruise < 0.15 && sp > groundSpeedMin) return true;
  return false;
}

/** @deprecated alias — prefer isOpenDistrictParity (air + ground mid). */
export function isAirDistrictParity(opts = {}) {
  return isOpenDistrictParity(opts);
}

export function computeCameraFollow({
  camSnapT, delta, followRate, liftGap, openCalm, hyperBlend, ultraHyper,
  airHyperLock = false, districtLock = false
}) {
  const locked = districtLock || airHyperLock;
  const nextSnap = Math.max(0, camSnapT - delta);
  const liftBoost = locked
    ? 1
    : ultraHyper
      ? (liftGap > 26 ? 1.35 : 0.7)
      : openCalm > 0.4
        ? (liftGap > 18 ? 2.2 : 1)
        : (hyperBlend > 0.85 ? 1.6 : (liftGap > 12 ? 4.5 : 1));
  const followBase = nextSnap > 0 ? 1 : -Math.expm1(-delta * followRate * liftBoost);
  // Mild mid-speed cap — heading is road-assisted now; don't under-follow into lag sway.
  let follow = followBase;
  if (nextSnap <= 0) {
    if (locked) {
      // Soft follow lag on world XZ chase IS the shake — stick like district's fixed rail.
      follow = Math.min(1, Math.max(follow, 0.92));
    } else if (ultraHyper) follow = Math.min(follow, 0.085);
    else if (openCalm > 0.25) follow = Math.min(follow, 0.22 - openCalm * 0.04);
  }
  return { camSnapT: nextSnap, follow };
}

/** Open-city chase follow rate: once calm, lock like circuit (~6.2) onto the now-stable rail. */
export function computeOpenChaseFollowRate({
  THREE, planetSky = 0, openCalm = 0, hyperBlend = 0, flyCruise = 0,
  airHyperLock = false, districtLock = false
}) {
  const locked = districtLock || airHyperLock;
  const base = THREE.MathUtils.lerp(6.2, 4.0, planetSky);
  // Mid calm: keep circuit/district-like follow (~6) so the lens doesn't hunt micro-moves.
  const calmed = THREE.MathUtils.lerp(base, THREE.MathUtils.lerp(5.8, 3.8, planetSky), openCalm);
  let rate = THREE.MathUtils.lerp(calmed, THREE.MathUtils.lerp(12, 7, openCalm), hyperBlend);
  const stick = THREE.MathUtils.lerp(24, 16, planetSky);
  if (locked) {
    // Stick to the car in world XZ (district equivalent of fixed targetZ).
    rate = flyCruise >= 0.15
      ? THREE.MathUtils.lerp(rate, stick, flyCruise)
      : stick;
  } else if (flyCruise >= 0.15) {
    // Slow/hover air: quiet chase so climb/yaw noise doesn't sway.
    rate = THREE.MathUtils.lerp(rate, THREE.MathUtils.lerp(4.2, 3.2, planetSky), flyCruise);
  }
  return rate;
}

export function applyCameraShake({
  THREE,
  camShake,
  camShakeVel,
  camShakeMag,
  delta,
  hyperBlend,
  openCalm,
  ultraHyper,
  absSpeed,
  speedRatio,
  tremorScale,
  camSnapT
}) {
  let nextMag = Math.max(0, camShakeMag - delta * 5.5);
  if (hyperBlend > 0.25) nextMag *= 1 - (hyperBlend - 0.25) * 1.1;
  if (openCalm > 0.2) nextMag *= 1 - openCalm * 0.85;
  if (ultraHyper) nextMag *= 0.08;
  const tremorMul = absSpeed > 14 ? 0 : (1 - absSpeed / 14);
  const tremor = speedRatio * tremorScale * tremorMul * 0.35;
  if (tremor > 1e-4 && camSnapT <= 0) {
    camShakeVel.x += (Math.random() - 0.5) * tremor;
    camShakeVel.y += (Math.random() - 0.5) * tremor * 0.45;
    camShakeVel.z += (Math.random() - 0.5) * tremor;
  }
  if (nextMag > 0.01) {
    camShakeVel.x += (Math.random() - 0.5) * nextMag * 0.8;
    camShakeVel.y += (Math.random() - 0.5) * nextMag * 0.45;
    camShakeVel.z += (Math.random() - 0.5) * nextMag * 0.8;
  }
  const springK = 70;
  const dampC = 18;
  camShakeVel.x += (-springK * camShake.x - dampC * camShakeVel.x) * delta;
  camShakeVel.y += (-springK * camShake.y - dampC * camShakeVel.y) * delta;
  camShakeVel.z += (-springK * camShake.z - dampC * camShakeVel.z) * delta;
  camShake.x += camShakeVel.x * delta;
  camShake.y += camShakeVel.y * delta;
  camShake.z += camShakeVel.z * delta;
  if (ultraHyper) {
    camShake.multiplyScalar(0.02);
    camShakeVel.multiplyScalar(0.02);
  } else if (hyperBlend > 0.55 || openCalm > 0.35) {
    const kill = openCalm > 0.35 ? THREE.MathUtils.lerp(0.35, 0.12, openCalm) : 0.35;
    camShake.multiplyScalar(kill);
    camShakeVel.multiplyScalar(kill);
  }
  return { camShakeMag: nextMag };
}

/** Filtered heading channel: chase cam catches up to car yaw without hard locks. */
export function advanceCamHeading({
  THREE, camHeading, heading, speed, delta, circuitActive, flying, steerInput, steer,
  openCalm = 0, airLock = false, districtLock = false
}) {
  // Include openCalm so ~100–150 km/h isn't stuck on the low-speed catch-up floor (4.5).
  const speedBlend = THREE.MathUtils.smoothstep(Math.abs(speed), 35, 70);
  const hb = Math.max(speedBlend, Math.min(1, openCalm));
  // District always aims with face. Open mid/high (ground or air) hard-locks the same way —
  // lagged camHeading on world XZ chase is lateral sway, not calm.
  if (districtLock || airLock) return { camHeading: heading, hyperBlend: hb };
  let catchUp;
  if (circuitActive) {
    catchUp = THREE.MathUtils.lerp(4.5, flying ? 7.5 : 16, hb);
  } else {
    const steering = Math.abs(steerInput) > 0.12 || Math.abs(steer) > 0.08;
    const ultra = Math.abs(speed) > 74;
    // Quiet mid-speed: match circuit catch-up (~4.5) — openCalm used to overshoot (~7–9) and
    // amplify residual yaw into chase sway. Steering still gets a snappier response.
    const calmMax = steering ? 10 : 4.5;
    const openMax = ultra ? 5.2 : (flying ? 7.5 : (steering ? 12 : 8));
    const target = openCalm > 0.2 ? THREE.MathUtils.lerp(openMax, calmMax, openCalm) : openMax;
    catchUp = THREE.MathUtils.lerp(4.5, target, Math.max(hb, openCalm * 0.9));
  }
  const next = camHeading
    + Math.atan2(Math.sin(heading - camHeading), Math.cos(heading - camHeading))
    * Math.min(1, delta * catchUp);
  return { camHeading: next, hyperBlend: hb };
}

/** Soften / kill impact micro-shakes as speed climbs so they don't stack into bounce. */
export function dampHighSpeedImpactShake({
  THREE, speed, circuitActive, flying, impactShake, camShakeMag, camShake, camShakeVel, pulseImpact
}) {
  const abs = Math.abs(speed);
  const hb = THREE.MathUtils.smoothstep(abs, 35, 70);
  let nextImpact = impactShake;
  let nextMag = camShakeMag;
  if (flying && abs > 14) {
    nextImpact = 0;
    nextMag *= 0.25;
    camShake.multiplyScalar(0.5);
    camShakeVel.multiplyScalar(0.5);
  } else if (!circuitActive && abs > 14) {
    // Kill impact micro-shake with openCalm onset — old >28 left 50–100 km/h shaky.
    nextImpact = 0;
    const ultra = abs > 74;
    nextMag *= ultra ? 0.05 : 0.22;
    camShake.multiplyScalar(ultra ? 0.15 : 0.3);
    camShakeVel.multiplyScalar(ultra ? 0.15 : 0.3);
  } else if (nextImpact > 0.1 && hb < 0.85) {
    pulseImpact(nextImpact * (1 - hb));
    nextImpact *= 0.35;
  } else if (hb >= 0.85) {
    nextImpact = 0;
    nextMag *= 0.5;
  }
  return { impactShake: nextImpact, camShakeMag: nextMag, hyperBlend: hb };
}

export function computeFovLerp({ flyCruise, ultraHyper, openCalm }) {
  // Prefer ultra/calm over flyCruise — air hyper used to keep the snappier 0.06 lerp
  // and read as FOV punch once openCalm was gated off in the sky.
  if (ultraHyper) return 0.028;
  if (openCalm > 0.3) return 0.04;
  if (flyCruise > 0.2) return 0.06;
  return 0.1;
}

/**
 * Air chase framing. Once flyCruise engages, freeze back/lookAhead/height-extra so a
 * vertical lift at 0 km/h doesn't morph the lens — that streamed lane marks in screen
 * space and looked like high-speed scrolling.
 * Fast air: shrink lookAhead — nonzero look-ahead + world XZ chase still reads as ground parallax.
 */
export function computeAirChaseFrame({
  THREE, flyCruise = 0, flyBlend = 0, chaseBack = 11.8, chaseHeight = 5.2, absSpeed = 0
}) {
  const cruise = flyCruise >= 0.15;
  // Lock to a mid-air pose (not continuing to track carY via flyBlend→1).
  const pose = cruise ? 0.55 : flyBlend;
  const parity = isAirDistrictParity({ flyCruise, absSpeed });
  return {
    cruise,
    pose,
    back: THREE.MathUtils.lerp(chaseBack, 22, pose),
    heightExtra: THREE.MathUtils.lerp(chaseHeight, 16 + (cruise ? 5.5 : flyBlend * 10), pose),
    lookAhead: parity ? 4 : THREE.MathUtils.lerp(16, 7, pose),
    lookYExtra: THREE.MathUtils.lerp(1.2, 0.35, pose)
  };
}

/**
 * Snap camera Y while airborne so climb bob from stepFlight doesn't parallax the deck.
 * Hover (~0 km/h) and fast air (>40 m/s) both need a hard Y lock; mid air keeps soft follow.
 */
export function shouldSnapAirCameraY({ flyCruise = 0, absSpeed = 0, hoverMax = 2 } = {}) {
  if (flyCruise < 0.15) return false;
  const sp = Math.abs(absSpeed);
  return sp < hoverMax || isAirDistrictParity({ flyCruise, absSpeed: sp });
}
