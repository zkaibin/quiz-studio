// Soft aim: snap an attack toward a nearby target inside a forward cone.

const DEG = Math.PI / 180;

/**
 * @param {{ x: number, z: number, yaw: number, targets: {x: number, z: number}[], maxDist?: number, coneDeg?: number }} opts
 * yaw is the avatar facing: forward is (sin(yaw), cos(yaw)), matching the explore rig.
 * @returns {{ x: number, z: number, dist: number, yaw: number } | null}
 */
export function aimAssist({ x, z, yaw, targets, maxDist = 4, coneDeg = 120 } = {}) {
  if (!targets?.length) return null;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const minDot = Math.cos((coneDeg * DEG) / 2);
  let best = null;
  for (const t of targets) {
    if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.z)) continue;
    const dx = t.x - x;
    const dz = t.z - z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2 || dist > maxDist) continue;
    const dot = (dx / dist) * fx + (dz / dist) * fz;
    if (dot < minDot) continue;
    if (!best || dist < best.dist) {
      best = { x: t.x, z: t.z, dist, yaw: Math.atan2(dx, dz) };
    }
  }
  return best;
}
