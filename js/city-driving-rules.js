// Pure drive-mode / flight / reward-session rules for City Driving.
// Shared by the game loop and Phase 3 deterministic harness.

export const DRIVE_MODES = ['district', 'open', 'race', 'real'];

/** Flying cars may use nitro flight in every drive mode. */
export function flyingAllowedInMode(mode) {
  return DRIVE_MODES.includes(mode);
}

export function normalizeDriveMode(raw, { planet = false } = {}) {
  if (raw === 'race' || raw === 'real' || raw === 'open' || raw === 'district') return raw;
  // Legacy "free": planet → open city, Earth → district corridor.
  if (raw === 'free') return planet ? 'open' : 'district';
  return planet ? 'open' : 'district';
}

export function resolveDriveMode(next, { planet = false } = {}) {
  let mode = normalizeDriveMode(next, { planet });
  if (planet && mode === 'district') mode = 'open';
  return mode;
}

/** District corridor lateral clamp: wider while airborne. */
export function districtLateralLimit(flying) {
  return flying ? 24 : 10.4;
}

/**
 * Shared nitrogen flight integrator (free + district).
 * floor: 0 on asphalt; open-city building hover may pass floor=3 when already airborne.
 */
export function stepFlight({
  THREE,
  altitude,
  climb,
  nitro,
  nitroFx = 0,
  delta,
  thrusting,
  maxAlt = 30,
  floor = 0
}) {
  let nextClimb = climb + (thrusting ? 34 : -7.2) * delta;
  nextClimb = THREE.MathUtils.clamp(nextClimb, -16, 22);
  let nextNitro = thrusting
    ? Math.max(0, nitro - delta * 0.028)
    : Math.min(1, nitro + delta * (altitude < 0.2 ? 0.3 : 0.045));
  let nextAlt = altitude + nextClimb * delta;
  let landedHard = false;
  if (nextAlt >= maxAlt) {
    nextAlt = maxAlt;
    nextClimb = Math.min(nextClimb, 0);
  }
  if (nextAlt <= floor) {
    if (floor === 0 && nextAlt < -nextClimb * delta - 0.01 && nextClimb < -9) {
      landedHard = true;
    }
    nextAlt = floor;
    nextClimb = Math.max(nextClimb, 0);
    if (floor === 0 && !thrusting) nextClimb = 0;
  }
  const nextFx = THREE.MathUtils.lerp(
    nitroFx,
    thrusting ? 1 : (nextAlt > 0.3 ? 0.18 : 0),
    Math.min(1, delta * 10)
  );
  return {
    altitude: nextAlt,
    climb: nextClimb,
    nitro: nextNitro,
    nitroFx: nextFx,
    landedHard,
    flying: nextAlt > 1.5
  };
}

/**
 * Idempotent reward-settlement guard used by showResults / Drive again.
 * Mirrors the in-game flags without DOM or Firestore.
 */
export function createRewardSessionGuard() {
  let rewardsSettled = false;
  let payoutInFlight = false;
  let pending = null;
  let sessionId = '';

  return {
    newSession(id) {
      sessionId = id || `run_${Date.now().toString(36)}`;
      rewardsSettled = false;
      payoutInFlight = false;
      pending = null;
      return sessionId;
    },
    begin(payload) {
      if (rewardsSettled) return { ok: false, reason: 'settled' };
      if (payoutInFlight) return { ok: false, reason: 'in-flight' };
      payoutInFlight = true;
      pending = payload || {};
      return { ok: true, sessionId };
    },
    settle() {
      rewardsSettled = true;
      payoutInFlight = false;
      pending = null;
    },
    fail() {
      // Keep unsettled so Drive again can retry the same claimId.
      payoutInFlight = false;
    },
    /** Drive again always unlocks, even mid-claim. */
    canDriveAgain() {
      return true;
    },
    get state() {
      return {
        sessionId,
        rewardsSettled,
        payoutInFlight,
        pending
      };
    }
  };
}
