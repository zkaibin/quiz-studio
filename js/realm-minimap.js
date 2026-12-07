// Explore minimap — heading-up, player-centered, stable mission pin + tap-to-go.

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/**
 * Resolve the current mission's map pin from world markers / relics / bosses.
 * Positions are authored marker/relic coords — never nudged by player proximity.
 */
export function resolveMissionDestination(mission, world) {
  if (!mission || !world) return null;
  const markers = world.markers || {};

  if (mission.targetId && markers[mission.targetId]) {
    const m = markers[mission.targetId];
    return {
      x: m.position.x,
      z: m.position.z,
      label: m.userData?.label || mission.title || mission.targetId
    };
  }

  if (mission.bossId) {
    for (const m of Object.values(markers)) {
      if (m.userData?.bossId === mission.bossId) {
        return {
          x: m.position.x,
          z: m.position.z,
          label: m.userData?.label || mission.title || 'Boss'
        };
      }
    }
  }

  if (mission.kind === 'collect' && Array.isArray(world.relics)) {
    const remaining = world.relics.filter((r) => !r.userData?.taken);
    if (!remaining.length) {
      return { x: 70, z: 24, label: 'Forest relics' };
    }
    // Stable cluster center so the pin does not hop between relics while approaching
    let sx = 0;
    let sz = 0;
    for (const r of remaining) {
      sx += r.position.x;
      sz += r.position.z;
    }
    return {
      x: sx / remaining.length,
      z: sz / remaining.length,
      label: remaining.length === 1 ? 'Last relic' : `${remaining.length} relics`
    };
  }

  return null;
}

/**
 * Canvas minimap — rotates with avatar facing (forward = up).
 */
export function createMinimap(canvas, {
  worldSize = 800,
  viewRadius = 140,
  getPlayer,
  getDestination,
  getYaw,
  getFacing,
  onTapWorld
} = {}) {
  if (!canvas) {
    return { update() {}, resize() {}, dispose() {}, worldFromEvent() { return null; } };
  }
  const ctx = canvas.getContext('2d');
  const half = worldSize / 2;
  let pulse = 0;
  let lastPlayer = { x: 0, z: 0 };
  let lastFacing = 0;

  function facingYaw() {
    const f = getFacing?.();
    if (Number.isFinite(f)) return f;
    return getYaw?.() ?? 0;
  }

  /** World → map (player-centered, heading-up). */
  function worldToMap(x, z, w, h, px, pz, yaw) {
    const dx = x - px;
    const dz = z - pz;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // Player forward (-sin, -cos), right (cos, -sin)
    const localX = dx * c + dz * (-s);
    const localZ = dx * (-s) + dz * (-c); // forward = +localZ
    const scale = (Math.min(w, h) * 0.42) / Math.max(24, viewRadius);
    return {
      x: w * 0.5 + localX * scale,
      y: h * 0.5 - localZ * scale
    };
  }

  /** Map click → world (inverse of worldToMap). */
  function mapToWorld(mx, my, w, h, px, pz, yaw) {
    const scale = (Math.min(w, h) * 0.42) / Math.max(24, viewRadius);
    const localX = (mx - w * 0.5) / scale;
    const localZ = (h * 0.5 - my) / scale;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    // Inverse: world = right*localX + forward*localZ
    const dx = c * localX + (-s) * localZ;
    const dz = (-s) * localX + (-c) * localZ;
    return {
      x: clamp(px + dx, -half + 6, half - 6),
      z: clamp(pz + dz, -half + 6, half - 6)
    };
  }

  function worldFromEvent(e) {
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width || canvas.clientWidth || 132;
    const cssH = rect.height || canvas.clientHeight || 132;
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const player = getPlayer?.() || lastPlayer;
    const yaw = facingYaw();
    return mapToWorld(mx, my, cssW, cssH, player.x, player.z, yaw);
  }

  function drawLandHint(w, h, px, pz, yaw) {
    const blobs = [
      { x: 0, z: 60, rx: 140, rz: 170, c: '#3f7a45' },
      { x: -220, z: 30, rx: 120, rz: 150, c: '#4a7c59' },
      { x: 200, z: -20, rx: 140, rz: 160, c: '#3d6b4f' },
      { x: 80, z: -160, rx: 45, rz: 40, c: '#457a52' }
    ];
    for (const b of blobs) {
      const p = worldToMap(b.x, b.z, w, h, px, pz, yaw);
      const scale = (Math.min(w, h) * 0.42) / Math.max(24, viewRadius);
      const sx = b.rx * scale;
      const sy = b.rz * scale;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, sx, sy, -yaw, 0, Math.PI * 2);
      ctx.fillStyle = b.c;
      ctx.globalAlpha = 0.55;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function update(dt = 0.016) {
    pulse += dt;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cssW = canvas.clientWidth || 132;
    const cssH = canvas.clientHeight || 132;
    const w = Math.round(cssW * dpr);
    const h = Math.round(cssH * dpr);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#1a5f7a';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(0, 0, cssW, cssH, 14);
    else ctx.rect(0, 0, cssW, cssH);
    ctx.fill();

    const player = getPlayer?.();
    const yaw = facingYaw();
    lastFacing = yaw;
    const px = player ? clamp(player.x, -half, half) : 0;
    const pz = player ? clamp(player.z, -half, half) : 0;
    lastPlayer = { x: px, z: pz };

    drawLandHint(cssW, cssH, px, pz, yaw);

    // Heading-up crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.1)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cssW * 0.5, 8);
    ctx.lineTo(cssW * 0.5, cssH - 8);
    ctx.moveTo(8, cssH * 0.5);
    ctx.lineTo(cssW - 8, cssH * 0.5);
    ctx.stroke();

    // "N" forward tick
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.font = 'bold 9px Sora, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▲', cssW * 0.5, 14);

    const dest = getDestination?.();
    let dMap = null;
    if (dest && Number.isFinite(dest.x) && Number.isFinite(dest.z)) {
      dMap = worldToMap(dest.x, dest.z, cssW, cssH, px, pz, yaw);
      // Clamp to edge if off-map — keep true bearing, never invent a fake nearby pin
      const pad = 10;
      const cx = cssW * 0.5;
      const cy = cssH * 0.5;
      const maxR = Math.min(cssW, cssH) * 0.5 - pad;
      const ox = dMap.x - cx;
      const oy = dMap.y - cy;
      const od = Math.hypot(ox, oy);
      if (od > maxR) {
        dMap = { x: cx + (ox / od) * maxR, y: cy + (oy / od) * maxR, edge: true };
      }
    }

    const pMap = { x: cssW * 0.5, y: cssH * 0.5 };

    if (dMap) {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(pMap.x, pMap.y);
      ctx.lineTo(dMap.x, dMap.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Player always faces up on heading-up map
    ctx.save();
    ctx.translate(pMap.x, pMap.y);
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fillStyle = '#38bdf8';
    ctx.fill();
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.25;
    ctx.stroke();
    ctx.restore();

    if (dMap) {
      const r = 5 + Math.sin(pulse * 4) * 1.5;
      ctx.beginPath();
      ctx.arc(dMap.x, dMap.y, r + 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(dMap.x, dMap.y, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
      ctx.strokeStyle = '#fff7ed';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(1, 1, cssW - 2, cssH - 2, 13);
    else ctx.rect(1, 1, cssW - 2, cssH - 2);
    ctx.stroke();
  }

  function onPointer(e) {
    if (!onTapWorld) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const world = worldFromEvent(e);
    if (world) onTapWorld(world.x, world.z, { source: 'minimap' });
  }

  canvas.style.touchAction = 'none';
  // Capture phase so explore window handlers never steal the map tap
  canvas.addEventListener('pointerdown', onPointer, { passive: false, capture: true });

  return {
    update,
    resize() { update(0); },
    worldFromEvent,
    dispose() {
      canvas.removeEventListener('pointerdown', onPointer, { capture: true });
    }
  };
}
