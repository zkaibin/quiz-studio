// Camera dynamics helpers for City Driving.
// Kept pure so city-driving.js can orchestrate mode state while this module
// handles smoothing / blend math.

export function advanceCameraSpeedSmoothing({ THREE, camSpeedSmooth, speed, delta }) {
  const absSpeed = Math.abs(speed);
  const camSmoothRate = absSpeed > 40 ? 1.4 : 2.4;
  const next = THREE.MathUtils.lerp(camSpeedSmooth, absSpeed, Math.min(1, delta * camSmoothRate));
  return { absSpeed, camSpeedSmooth: next };
}

export function computeFreeCameraBlend({
  THREE, free, fly, carY, camSpeedSmooth, freeActive, circuitActive
}) {
  const flyCruise = free && fly && carY > 1.5 ? THREE.MathUtils.smoothstep(carY, 1.5, 8) : 0;
  const hyperBlend = free
    ? THREE.MathUtils.smoothstep(camSpeedSmooth, 35, 70) * (1 - flyCruise * 0.88)
    : 0;
  const openStreet = free && freeActive && !circuitActive && flyCruise < 0.15;
  const openCalm = openStreet ? THREE.MathUtils.smoothstep(camSpeedSmooth, 32, 58) : 0;
  const ultraHyper = openStreet && camSpeedSmooth > 74;
  return { flyCruise, hyperBlend, openStreet, openCalm, ultraHyper };
}

export function computeCameraFollow({
  camSnapT, delta, followRate, liftGap, openCalm, hyperBlend, ultraHyper
}) {
  const nextSnap = Math.max(0, camSnapT - delta);
  const liftBoost = ultraHyper
    ? (liftGap > 26 ? 1.35 : 0.7)
    : openCalm > 0.4
      ? (liftGap > 18 ? 2.2 : 1)
      : (hyperBlend > 0.85 ? 1.6 : (liftGap > 12 ? 4.5 : 1));
  const followBase = nextSnap > 0 ? 1 : Math.min(1, delta * followRate * liftBoost);
  const follow = ultraHyper && nextSnap <= 0 ? Math.min(followBase, 0.085) : followBase;
  return { camSnapT: nextSnap, follow };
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
  const tremorMul = absSpeed > 22 ? 0 : (1 - absSpeed / 22);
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
