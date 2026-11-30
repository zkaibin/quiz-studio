/**
 * Road surface friction + mild elevation helpers for City Driving.
 */

import { groundHeight, groundSlopeMagnitude, nearestRoad, usesOrganicLayout } from './city-terrain.js';
import { DRIVE_LIMIT, currentCity, isDrivable, kerbOffset } from './city-map.js';

export const SURFACE = {
  asphalt: 1.0,
  wet: 0.78,
  grass: 0.55,
  kerb: 0.7,
  dirt: 0.62
};

/**
 * Estimate friction under the car for open / district / real modes.
 * @param {{ x:number, z:number, realCity?: any, night?: boolean, raining?: boolean, onCircuit?: boolean, circuitDist?: number, circuitHalf?: number }} opts
 */
export function sampleSurface(opts = {}) {
  const {
    x = 0,
    z = 0,
    realCity = null,
    night = false,
    raining = false,
    onCircuit = false,
    circuitDist = 0,
    circuitHalf = 17
  } = opts;

  let kind = 'asphalt';
  let mu = SURFACE.asphalt;
  let onRoad = true;

  if (onCircuit) {
    const half = circuitHalf || 17;
    if (circuitDist > half + 2) {
      kind = 'grass';
      mu = SURFACE.grass;
      onRoad = false;
    } else if (circuitDist > half - 0.8) {
      kind = 'kerb';
      mu = SURFACE.kerb;
    }
  } else if (realCity?.ready) {
    onRoad = !!realCity.onRoad?.(x, z, 0.6);
    if (!onRoad) {
      kind = realCity.isDrivable?.(x, z) ? 'dirt' : 'dirt';
      mu = SURFACE.dirt;
    }
  } else {
    const city = currentCity();
    onRoad = isDrivable(x, z);
    if (!onRoad) {
      kind = 'grass';
      mu = SURFACE.grass;
    } else {
      const off = kerbOffset(x, z);
      if (off > DRIVE_LIMIT - 1.8) {
        kind = 'kerb';
        mu = SURFACE.kerb;
      }
      if (usesOrganicLayout(city)) {
        const road = nearestRoad(x, z, city);
        // Slight grip drop on sharper organic bends (camber proxy).
        if (road.dist > 6) mu *= 0.97;
      }
    }
  }

  if (raining) {
    mu *= SURFACE.wet / SURFACE.asphalt;
    if (kind === 'asphalt') kind = 'wet';
  } else if (night && kind === 'asphalt') {
    mu *= 0.96;
  }

  return { kind, mu: Math.max(0.3, Math.min(1.2, mu)), onRoad };
}

/** Deck height + gentle slope for chassis pitch/roll. */
export function sampleGroundPose(x, z, { real = false } = {}) {
  if (real) return { y: 0, slopeX: 0, slopeZ: 0, slope: 0 };
  const city = currentCity();
  const y = groundHeight(x, z, city);
  const eps = 1.4;
  const slopeX = (groundHeight(x + eps, z, city) - groundHeight(x - eps, z, city)) / (2 * eps);
  const slopeZ = (groundHeight(x, z + eps, city) - groundHeight(x, z - eps, city)) / (2 * eps);
  return {
    y,
    slopeX,
    slopeZ,
    slope: groundSlopeMagnitude(x, z, city, eps)
  };
}
