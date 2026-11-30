/**
 * Pacejka-lite single-track tyre model for City Driving.
 * Keeps the familiar arcade throttle curves, but adds lateral slip,
 * yaw inertia, and brake/accel weight transfer so cars feel planted.
 */

export function createTyreState() {
  return {
    latVel: 0,
    yawRate: 0,
    slip: 0,
    scrub: 0,
    loadFront: 0.5,
    loadRear: 0.5
  };
}

export function resetTyreState(state) {
  if (!state) return createTyreState();
  state.latVel = 0;
  state.yawRate = 0;
  state.slip = 0;
  state.scrub = 0;
  state.loadFront = 0.5;
  state.loadRear = 0.5;
  return state;
}

const MASS = 1450;
const G = 9.81;
const IZ = 2400;

/**
 * Integrate lateral tyre forces for one fixed sim step.
 * @returns updated { speed, heading, turnRate, slip, scrub, latVel, yawRate, loadFront, loadRear }
 */
export function stepTyreVehicle({
  speed = 0,
  heading = 0,
  steer = 0,
  wheelbase = 2.7,
  handling = 1,
  mu = 1,
  braking = false,
  throttle = false,
  handbrake = false,
  airborne = false,
  delta = 1 / 60,
  state = null
} = {}) {
  const st = state || createTyreState();
  const wb = Math.max(2.2, Number(wheelbase) || 2.7);
  const a = wb * 0.45;
  const b = wb * 0.55;
  const grip = Math.max(0.55, Number(handling) || 1);
  const surface = Math.max(0.25, Math.min(1.35, Number(mu) || 1));
  const dt = Math.max(0, Number(delta) || 0);
  let vx = Number(speed) || 0;
  let vy = Number(st.latVel) || 0;
  let omega = Number(st.yawRate) || 0;

  if (airborne || dt <= 0) {
    // Bleed lateral energy in the air; caller still advances heading from turnRate.
    vy *= Math.max(0, 1 - dt * 1.6);
    omega *= Math.max(0, 1 - dt * 1.2);
    omega *= 0.35;
    st.latVel = vy;
    st.yawRate = omega;
    st.slip = 0;
    st.scrub = 0;
    st.loadFront = 0.5;
    st.loadRear = 0.5;
    return {
      speed: vx,
      heading,
      turnRate: omega,
      slip: 0,
      scrub: 0,
      latVel: vy,
      yawRate: omega,
      loadFront: 0.5,
      loadRear: 0.5,
      state: st
    };
  }

  const absVx = Math.abs(vx);
  // Low-speed kinematic fallback — slip angles explode near zero.
  if (absVx < 1.8) {
    const turnRate = (vx / wb) * Math.tan(steer);
    vy *= Math.max(0, 1 - dt * 8);
    omega = turnRate;
    st.latVel = vy;
    st.yawRate = omega;
    st.slip = Math.min(1, Math.abs(steer) * 0.35);
    st.scrub = 0;
    st.loadFront = braking ? 0.62 : (throttle ? 0.42 : 0.5);
    st.loadRear = 1 - st.loadFront;
    return {
      speed: vx,
      heading,
      turnRate,
      slip: st.slip,
      scrub: 0,
      latVel: vy,
      yawRate: omega,
      loadFront: st.loadFront,
      loadRear: st.loadRear,
      state: st
    };
  }

  // Longitudinal accel estimate for weight transfer (from brake/throttle intent).
  const axGuess = braking ? -7.5 : (throttle ? 4.5 : -0.6);
  const transfer = Math.max(-0.22, Math.min(0.22, (-axGuess * 0.035) / Math.max(0.8, wb)));
  const loadFront = Math.max(0.28, Math.min(0.72, 0.5 + transfer));
  const loadRear = 1 - loadFront;

  const Cf = 78000 * grip * surface;
  const Cr = 82000 * grip * surface * (handbrake ? 0.32 : 1);
  const signVx = vx >= 0 ? 1 : -1;

  const alphaF = steer - Math.atan2(vy + omega * a, absVx) * signVx;
  const alphaR = -Math.atan2(vy - omega * b, absVx) * signVx;

  // Soft Pacejka-ish saturation: C·α / (1 + (C·α / Fmax)^2)^0.5
  const peakF = MASS * G * loadFront * surface * 1.05;
  const peakR = MASS * G * loadRear * surface * (handbrake ? 0.55 : 1.05);
  const rawF = Cf * alphaF;
  const rawR = Cr * alphaR;
  const FyF = rawF / Math.sqrt(1 + (rawF / Math.max(1, peakF)) ** 2);
  const FyR = rawR / Math.sqrt(1 + (rawR / Math.max(1, peakR)) ** 2);

  const ay = (FyF + FyR) / MASS;
  const yawAcc = (a * FyF - b * FyR) / IZ;

  vy += ay * dt;
  omega += yawAcc * dt;

  // Body-frame damping so high-speed weave settles.
  const damp = Math.max(0, 1 - dt * (1.8 + absVx * 0.015));
  vy *= damp;
  omega *= Math.max(0, 1 - dt * 0.9);

  // Cap lateral speed relative to longitudinal (arcade stability).
  const maxLat = Math.max(2.5, absVx * 0.55);
  if (vy > maxLat) vy = maxLat;
  if (vy < -maxLat) vy = -maxLat;

  const slip = Math.min(1, (Math.abs(alphaF) * 0.55 + Math.abs(alphaR) * 0.7) / 0.55);
  const scrub = Math.min(1, (Math.abs(FyF) + Math.abs(FyR)) / (MASS * G * 1.6));
  // Tyre scrub bleeds a little longitudinal speed when sliding.
  if (slip > 0.18 && absVx > 4) {
    const loss = scrub * slip * absVx * 0.55 * dt;
    vx = vx > 0 ? Math.max(0, vx - loss) : Math.min(0, vx + loss);
  }

  // Blend a touch of classic bicycle yaw so keyboard players still get predictable turn-in.
  const kinTurn = (vx / wb) * Math.tan(steer);
  const blend = Math.min(0.35, 0.12 + grip * 0.08);
  omega = omega + (kinTurn - omega) * blend;

  st.latVel = vy;
  st.yawRate = omega;
  st.slip = slip;
  st.scrub = scrub;
  st.loadFront = loadFront;
  st.loadRear = loadRear;

  return {
    speed: vx,
    heading,
    turnRate: omega,
    slip,
    scrub,
    latVel: vy,
    yawRate: omega,
    loadFront,
    loadRear,
    state: st
  };
}

/** World-space lateral drift offset for one step (body +Y → world). */
export function lateralWorldDelta(heading, latVel, delta) {
  const d = (Number(latVel) || 0) * (Number(delta) || 0);
  // heading 0 = −Z; lateral + is to the right (+X when heading 0).
  return {
    dx: Math.cos(heading) * d,
    dz: Math.sin(heading) * d
  };
}
