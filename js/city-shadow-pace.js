/** Open-city directional shadows: when to cast while the sun focus tracks the car.
 *  Circuit/district must NOT use this path — sparse casters + continuous sun track stay calm,
 *  and mid-race re-anchors / castShadow toggles read as shake on the ribbon. */

/**
 * Pace at/below which stabilizeShadows *used* to keep casting (≈80 km/h).
 * Kept for harness/docs; casting under stabilize is always off now — at 10–18 m/s the
 * 16 m re-anchor pops read as low-speed shake, and above 18 the crawl did the same.
 */
export const FREE_SHADOW_PACE_M_S = 18;

/** Metres the car may travel before the open-city shadow focus re-anchors. */
export const FREE_SHADOW_REANCHOR_M = 16;

/** Open-city stabilize path never casts — crawl and discrete re-anchors both read as shake. */
export function freeRoamCastShadow(_pace, _threshold = FREE_SHADOW_PACE_M_S) {
  return false;
}

export function shouldReanchorShadow(dx, dz, limit = FREE_SHADOW_REANCHOR_M) {
  return Math.hypot(Number(dx) || 0, Number(dz) || 0) > limit;
}

/** Parse followPlayer's optional 4th arg. A bare number is pace only (circuit-safe). */
export function parseFollowShadowOpts(paceOrOpts) {
  if (paceOrOpts != null && typeof paceOrOpts === 'object') {
    return {
      pace: Number(paceOrOpts.pace) || 0,
      stabilizeShadows: !!paceOrOpts.stabilizeShadows
    };
  }
  return { pace: Number(paceOrOpts) || 0, stabilizeShadows: false };
}
