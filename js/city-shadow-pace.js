/** Free-roam directional shadows: when to cast while the sun focus tracks the car. */

/** Above this speed (m/s ≈ 80 km/h), open-city dynamic shadows crawl and read as shake. */
export const FREE_SHADOW_PACE_M_S = 18;

/** Metres the car may travel before the free-roam shadow focus re-anchors. */
export const FREE_SHADOW_REANCHOR_M = 16;

export function freeRoamCastShadow(pace, threshold = FREE_SHADOW_PACE_M_S) {
  return Math.abs(Number(pace) || 0) <= threshold;
}

export function shouldReanchorShadow(dx, dz, limit = FREE_SHADOW_REANCHOR_M) {
  return Math.hypot(Number(dx) || 0, Number(dz) || 0) > limit;
}
