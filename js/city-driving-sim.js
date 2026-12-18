// Fixed-timestep + hot-path helpers for City Driving (Phase 2).

export const DEFAULT_SIM_DT = 1 / 60;
export const DEFAULT_MAX_STEPS = 4;
// Keep normal road travel in real time down to 5 FPS. Still bound work
// after a long stall and never simulate time spent in a hidden tab.
export const ROAD_MAX_STEPS = 12;

export function roadFrame(elapsedMs, dt, maxSteps) {
  const elapsed = Math.max(0, elapsedMs / 1000);
  const delta = Math.min(elapsed, dt * maxSteps);
  return { delta, rate: elapsed > 0 ? delta / elapsed : 1 };
}

export function measuredTravel(moved, delta, speed, limit) {
  // A respawn or position correction must not add a teleport to the trip.
  return moved > limit * 1.25 * delta ? Math.abs(speed) * delta : moved;
}

/**
 * Accumulate render frame time and consume fixed simulation steps.
 * Leftover time stays in the accumulator for the next frame.
 */
export function createFixedTimestep({
  dt = DEFAULT_SIM_DT,
  maxSteps = DEFAULT_MAX_STEPS
} = {}) {
  let acc = 0;
  return {
    get dt() { return dt; },
    get accumulator() { return acc; },
    reset() { acc = 0; },
    /**
     * @param {number} frameDelta seconds since last frame (already clamped by caller)
     * @param {(simDt: number) => void} onStep
     * @returns {{ steps: number, alpha: number }}
     */
    consume(frameDelta, onStep) {
      const add = Math.max(0, Number(frameDelta) || 0);
      acc += add;
      let steps = 0;
      while (acc + 1e-12 >= dt && steps < maxSteps) {
        onStep(dt);
        acc -= dt;
        steps += 1;
      }
      // Avoid spiral-of-death leftovers after a capped burst.
      if (steps >= maxSteps) acc = Math.min(acc, dt);
      acc = Math.max(0, acc);
      return { steps, alpha: acc / dt };
    }
  };
}

/**
 * Quantized spatial cache for expensive (x,z) queries within one sim/render frame.
 * Call beginFrame() once at the start of each animation frame.
 */
export function createSpatialQueryCache({ quantum = 0.25 } = {}) {
  const map = new Map();
  const q = Math.max(1e-3, quantum);
  return {
    beginFrame() { map.clear(); },
    get size() { return map.size; },
    key(x, z) {
      return `${Math.round(x / q)}:${Math.round(z / q)}`;
    },
    get(x, z) {
      return map.get(this.key(x, z));
    },
    set(x, z, value) {
      map.set(this.key(x, z), value);
      return value;
    },
    wrap(fn) {
      return (x, z, ...rest) => {
        const hit = this.get(x, z);
        if (hit !== undefined) return hit;
        return this.set(x, z, fn(x, z, ...rest));
      };
    }
  };
}
