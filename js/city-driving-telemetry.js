// Camera / physics jitter telemetry for City Driving (Phase 3).
// Collects short envelopes so harness tests (and optional in-game debug) can
// assert high-speed stability without reading the full frame log.

function rms(values) {
  if (!values.length) return 0;
  let sum = 0;
  for (const v of values) sum += v * v;
  return Math.sqrt(sum / values.length);
}

function maxAbs(values) {
  let m = 0;
  for (const v of values) {
    const a = Math.abs(v);
    if (a > m) m = a;
  }
  return m;
}

/**
 * @param {{ maxSamples?: number }} [opts]
 */
export function createJitterTelemetry({ maxSamples = 720 } = {}) {
  const samples = [];
  return {
    get size() { return samples.length; },
    clear() { samples.length = 0; },
    /**
     * @param {{
     *   t?: number,
     *   speed?: number,
     *   camShake?: number,
     *   follow?: number,
     *   headingErr?: number,
     *   altitude?: number,
     *   ultraHyper?: boolean,
     *   mode?: string
     * }} sample
     */
    push(sample = {}) {
      samples.push({
        t: Number(sample.t) || 0,
        speed: Number(sample.speed) || 0,
        camShake: Number(sample.camShake) || 0,
        follow: Number(sample.follow) || 0,
        headingErr: Number(sample.headingErr) || 0,
        altitude: Number(sample.altitude) || 0,
        ultraHyper: !!sample.ultraHyper,
        mode: sample.mode || ''
      });
      if (samples.length > maxSamples) samples.splice(0, samples.length - maxSamples);
    },
    /**
     * Summarize envelopes. Optionally filter to high-speed / ultra-hyper samples.
     * @param {{ minSpeed?: number, ultraOnly?: boolean }} [filter]
     */
    snapshot(filter = {}) {
      const minSpeed = filter.minSpeed ?? 0;
      const rows = samples.filter((s) => {
        if (s.speed < minSpeed) return false;
        if (filter.ultraOnly && !s.ultraHyper) return false;
        return true;
      });
      const cam = rows.map((s) => s.camShake);
      const follow = rows.map((s) => s.follow);
      const heading = rows.map((s) => s.headingErr);
      const speed = rows.map((s) => s.speed);
      return {
        count: rows.length,
        total: samples.length,
        speedMax: maxAbs(speed),
        camShakeMax: maxAbs(cam),
        camShakeRms: rms(cam),
        followMax: maxAbs(follow),
        followRms: rms(follow),
        headingErrMax: maxAbs(heading),
        headingErrRms: rms(heading),
        altitudeMax: maxAbs(rows.map((s) => s.altitude))
      };
    }
  };
}

/**
 * Returns null when within limits, otherwise a short failure reason.
 * @param {ReturnType<ReturnType<typeof createJitterTelemetry>['snapshot']>} snap
 * @param {{
 *   minCount?: number,
 *   camShakeMax?: number,
 *   camShakeRms?: number,
 *   followMax?: number,
 *   headingErrMax?: number
 * }} limits
 */
export function envelopeWithin(snap, limits = {}) {
  if ((snap.count || 0) < (limits.minCount ?? 1)) {
    return `expected at least ${limits.minCount ?? 1} samples, got ${snap.count || 0}`;
  }
  if (limits.camShakeMax != null && snap.camShakeMax > limits.camShakeMax) {
    return `camShakeMax ${snap.camShakeMax.toFixed(4)} > ${limits.camShakeMax}`;
  }
  if (limits.camShakeRms != null && snap.camShakeRms > limits.camShakeRms) {
    return `camShakeRms ${snap.camShakeRms.toFixed(4)} > ${limits.camShakeRms}`;
  }
  if (limits.followMax != null && snap.followMax > limits.followMax) {
    return `followMax ${snap.followMax.toFixed(4)} > ${limits.followMax}`;
  }
  if (limits.headingErrMax != null && snap.headingErrMax > limits.headingErrMax) {
    return `headingErrMax ${snap.headingErrMax.toFixed(4)} > ${limits.headingErrMax}`;
  }
  return null;
}
