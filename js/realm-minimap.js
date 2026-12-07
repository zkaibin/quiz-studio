// Explore minimap — player + mission destination on Mini Terra.

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

/**
 * Resolve the current mission's map pin from world markers / relics / bosses.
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
    const next = world.relics.find((r) => !r.userData?.taken);
    if (next) {
      return {
        x: next.position.x,
        z: next.position.z,
        label: 'Next relic'
      };
    }
    // Fallback: forest belt center if all collected
    return { x: 120, z: 30, label: 'Forest relics' };
  }

  return null;
}

/**
 * Canvas minimap controller.
 */
export function createMinimap(canvas, {
  worldSize = 800,
  getPlayer,
  getDestination,
  getYaw
} = {}) {
  if (!canvas) {
    return { update() {}, resize() {}, dispose() {} };
  }
  const ctx = canvas.getContext('2d');
  const half = worldSize / 2;
  let pulse = 0;

  function worldToMap(x, z, w, h) {
    const pad = 8;
    const mx = pad + ((x + half) / worldSize) * (w - pad * 2);
    const my = pad + ((z + half) / worldSize) * (h - pad * 2);
    return { x: mx, y: my };
  }

  function drawLandHint(w, h) {
    // Soft continent blobs (matches Mini Terra masks roughly)
    const blobs = [
      { x: 0, z: 60, rx: 140, rz: 170, c: '#3f7a45' },
      { x: -220, z: 30, rx: 120, rz: 150, c: '#4a7c59' },
      { x: 200, z: -20, rx: 140, rz: 160, c: '#3d6b4f' },
      { x: 80, z: -160, rx: 45, rz: 40, c: '#457a52' }
    ];
    for (const b of blobs) {
      const p = worldToMap(b.x, b.z, w, h);
      const sx = (b.rx / worldSize) * (w - 16);
      const sy = (b.rz / worldSize) * (h - 16);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, sx, sy, 0, 0, Math.PI * 2);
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

    // Ocean base
    ctx.clearRect(0, 0, cssW, cssH);
    ctx.fillStyle = '#1a5f7a';
    ctx.beginPath();
    ctx.roundRect?.(0, 0, cssW, cssH, 14);
    if (!ctx.roundRect) {
      ctx.rect(0, 0, cssW, cssH);
    }
    ctx.fill();

    drawLandHint(cssW, cssH);

    // Grid
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const gx = (cssW / 4) * i;
      const gy = (cssH / 4) * i;
      ctx.beginPath();
      ctx.moveTo(gx, 6);
      ctx.lineTo(gx, cssH - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(6, gy);
      ctx.lineTo(cssW - 6, gy);
      ctx.stroke();
    }

    const player = getPlayer?.();
    const dest = getDestination?.();
    let pMap = null;
    let dMap = null;
    if (player) {
      pMap = worldToMap(
        clamp(player.x, -half, half),
        clamp(player.z, -half, half),
        cssW,
        cssH
      );
    }
    if (dest && Number.isFinite(dest.x) && Number.isFinite(dest.z)) {
      dMap = worldToMap(dest.x, dest.z, cssW, cssH);
      // Nudge goal marker if it sits on top of the player so both stay readable
      if (pMap) {
        const dx = dMap.x - pMap.x;
        const dy = dMap.y - pMap.y;
        if (Math.hypot(dx, dy) < 10) {
          dMap = { x: pMap.x + 10, y: pMap.y - 10 };
        }
      }
    }

    // Route under markers
    if (pMap && dMap) {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(pMap.x, pMap.y);
      ctx.lineTo(dMap.x, dMap.y);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Player
    if (pMap) {
      const yaw = getYaw?.() ?? 0;
      ctx.save();
      ctx.translate(pMap.x, pMap.y);
      // Map Z+ is down on canvas; player forward in world is -Z when yaw=0 → up on map
      ctx.rotate(yaw);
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
    }

    // Destination on top (always visible)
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

    // Border
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(1, 1, cssW - 2, cssH - 2, 13);
    else ctx.rect(1, 1, cssW - 2, cssH - 2);
    ctx.stroke();
  }

  return {
    update,
    resize() { update(0); },
    dispose() {}
  };
}
