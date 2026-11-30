/** Open-city directional shadows: when to cast while the sun focus tracks the car.
 *  Circuit/district must NOT use this path — sparse casters + continuous sun track stay calm,
 *  and mid-race re-anchors / castShadow toggles read as shake on the ribbon. */

/** Above this speed (m/s ≈ 80 km/h), open-city dynamic shadows crawl and read as shake. */
export const FREE_SHADOW_PACE_M_S = 18;

/** Metres the car may travel before the open-city shadow focus re-anchors. */
export const FREE_SHADOW_REANCHOR_M = 16;

export function freeRoamCastShadow(pace, threshold = FREE_SHADOW_PACE_M_S) {
  return Math.abs(Number(pace) || 0) <= threshold;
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
