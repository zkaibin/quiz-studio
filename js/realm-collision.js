// Lightweight XZ collision: building boxes, tree cylinders, camera segment tests.

export function createCollisionWorld() {
  const boxes = [];
  const cylinders = [];
  const faded = new Set();

  function addBox(x, z, w, d, h, baseY = 0, mesh = null) {
    boxes.push({
      minX: x - w / 2,
      maxX: x + w / 2,
      minZ: z - d / 2,
      maxZ: z + d / 2,
      baseY,
      top: baseY + h,
      mesh
    });
  }

  function addCylinder(x, z, r, h, baseY = 0, mesh = null) {
    cylinders.push({ x, z, r, baseY, top: baseY + h, mesh });
  }

  function blocks(col, y) {
    return y < col.top - 0.25 && y + 1.7 > col.baseY;
  }

  function nearBox(b, x, z, pad) {
    return x >= b.minX - pad && x <= b.maxX + pad && z >= b.minZ - pad && z <= b.maxZ + pad;
  }

  function overlaps(x, z, y, radius) {
    for (const b of boxes) {
      if (!nearBox(b, x, z, radius + 1)) continue;
      if (!blocks(b, y)) continue;
      const cx = Math.max(b.minX, Math.min(x, b.maxX));
      const cz = Math.max(b.minZ, Math.min(z, b.maxZ));
      if ((x - cx) ** 2 + (z - cz) ** 2 < radius * radius) return true;
    }
    const reach = radius + 2.5;
    for (const c of cylinders) {
      if (Math.abs(x - c.x) > reach || Math.abs(z - c.z) > reach) continue;
      if (!blocks(c, y)) continue;
      if (Math.hypot(x - c.x, z - c.z) < c.r + radius) return true;
    }
    return false;
  }

  function resolve(x, z, y, radius) {
    let cx = x;
    let cz = z;
    for (let pass = 0; pass < 3; pass++) {
      for (const b of boxes) {
        if (!nearBox(b, cx, cz, radius + 1)) continue;
        if (!blocks(b, y)) continue;
        const closestX = Math.max(b.minX, Math.min(cx, b.maxX));
        const closestZ = Math.max(b.minZ, Math.min(cz, b.maxZ));
        let dx = cx - closestX;
        let dz = cz - closestZ;
        const d2 = dx * dx + dz * dz;
        if (d2 >= radius * radius) continue;
        const d = Math.sqrt(d2);
        if (d < 1e-5) {
          const left = cx - b.minX;
          const right = b.maxX - cx;
          const near = cz - b.minZ;
          const far = b.maxZ - cz;
          const m = Math.min(left, right, near, far);
          if (m === left) cx = b.minX - radius - 0.02;
          else if (m === right) cx = b.maxX + radius + 0.02;
          else if (m === near) cz = b.minZ - radius - 0.02;
          else cz = b.maxZ + radius + 0.02;
        } else {
          const push = radius - d + 0.02;
          cx += (dx / d) * push;
          cz += (dz / d) * push;
        }
      }
      for (const c of cylinders) {
        if (Math.abs(cx - c.x) > radius + c.r + 1 || Math.abs(cz - c.z) > radius + c.r + 1) continue;
        if (!blocks(c, y)) continue;
        let dx = cx - c.x;
        let dz = cz - c.z;
        let d = Math.hypot(dx, dz);
        const min = c.r + radius;
        if (d >= min) continue;
        if (d < 1e-5) { dx = 1; dz = 0; d = 1; }
        const push = min - d + 0.02;
        cx += (dx / d) * push;
        cz += (dz / d) * push;
      }
    }
    return {
      x: cx,
      z: cz,
      stuck: overlaps(cx, cz, y, radius * 0.65)
    };
  }

  function restoreFades() {
    for (const mesh of faded) {
      const m = mesh?.material;
      const saved = m?.userData?._fadeSaved;
      if (!m || !saved) continue;
      m.opacity = saved.opacity;
      m.transparent = saved.transparent;
      m.depthWrite = saved.depthWrite;
      m.needsUpdate = true;
    }
    faded.clear();
  }

  function fadeMesh(mesh) {
    const m = mesh?.material;
    if (!m || !m.userData?.fadeOk || Array.isArray(mesh.material)) return;
    if (!m.userData._fadeSaved) {
      m.userData._fadeSaved = {
        opacity: m.opacity,
        transparent: m.transparent,
        depthWrite: m.depthWrite
      };
    }
    m.transparent = true;
    m.opacity = 0.18;
    m.depthWrite = false;
    m.needsUpdate = true;
    faded.add(mesh);
  }

  /** Returns the first blocking collider along a segment, or null. */
  function segmentHit(ax, ay, az, bx, by, bz) {
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = ax + (bx - ax) * t;
      const y = ay + (by - ay) * t;
      const z = az + (bz - az) * t;
      for (const b of boxes) {
        if (y < b.baseY - 0.2 || y > b.top) continue;
        if (x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) {
          if (b.mesh) fadeMesh(b.mesh);
          return { t, mesh: b.mesh || null };
        }
      }
      for (const c of cylinders) {
        if (y < c.baseY - 0.2 || y > c.top) continue;
        if (Math.hypot(x - c.x, z - c.z) < c.r) {
          if (c.mesh) fadeMesh(c.mesh);
          return { t, mesh: c.mesh || null };
        }
      }
    }
    return null;
  }

  return {
    addBox,
    addCylinder,
    resolve,
    overlaps,
    segmentHit,
    restoreFades,
    get boxes() { return boxes; },
    get cylinders() { return cylinders; }
  };
}
