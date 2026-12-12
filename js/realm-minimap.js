// Explore minimap — camera-view-up (screen forward = map up), player-centered, hold-to-steer.
import { hardenPlaySurface } from './realm-browser-zoom.js';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Camera orbit yaw → view axes matching realm-explore movement / Three.js lookAt:
 * camForward = (-sin yaw, -cos yaw), camRight = (cos yaw, -sin yaw).
 * Map up = camera forward (into the screen); map right = screen right.
 *
 * Note: with the default third-person rig (yaw=π looking +Z), screen-right is
 * world -X — so geographic east is on the LEFT of both the 3D view and the map.
 */
export function viewBasis(cameraYaw) {
  const y = Number.isFinite(cameraYaw) ? cameraYaw : Math.PI;
  return {
    fx: -Math.sin(y),
    fz: -Math.cos(y),
    rx: Math.cos(y),
    rz: -Math.sin(y),
    lookYaw: wrapAngle(y + Math.PI)
  };
}

/** Project a world XZ offset into camera view space (right, forward). */
export function viewProject(dx, dz, cameraYaw) {
  const b = viewBasis(cameraYaw);
  return {
    right: dx * b.rx + dz * b.rz,
    forward: dx * b.fx + dz * b.fz,
    ...b
  };
}

/**
 * Bearing in the camera view: 0 = ahead (into screen), +π/2 = screen-right.
 * Use for minimap chevron and the on-screen goal arrow so they match what you see.
 */
export function viewBearing(dx, dz, cameraYaw) {
  const { right, forward } = viewProject(dx, dz, cameraYaw);
  return Math.atan2(right, forward);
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
 * Canvas minimap — oriented to the camera view (not geographic north).
 * Land left/right matches the 3D scene; only the avatar chevron rotates.
 * Camera stays fixed during hold-steer, so the map does not spin with the avatar.
 */
export function createMinimap(canvas, {
  worldSize = 800,
  viewRadius = 120,
  getPlayer,
  getDestination,
  getPins,
  getYaw,
  getFacing,
  getViewRadius,
  onTapWorld,
  onHoldWorld
} = {}) {
  if (!canvas) {
    return { update() {}, resize() {}, dispose() {}, worldFromEvent() { return null; } };
  }
  const ctx = canvas.getContext('2d');
  const half = worldSize / 2;
  let pulse = 0;
  let lastPlayer = { x: 0, z: 0 };

  function cameraYaw() {
    const y = getYaw?.();
    // Default must match createExplorer init (behind avatar facing +Z), not 0
    if (Number.isFinite(y)) return y;
    return Math.PI;
  }

  function avatarFacing() {
    const f = getFacing?.();
    if (Number.isFinite(f)) return f;
    return 0;
  }

  function mapScale(w, h) {
    const radius = getViewRadius?.();
    const span = Number.isFinite(radius) && radius > 0 ? radius : viewRadius;
    return (Math.min(w, h) * 0.42) / Math.max(8, span);
  }

  /** World → map (player-centered, camera-forward = up, screen-right = right). */
  function worldToMap(x, z, w, h, px, pz, yaw) {
    const dx = x - px;
    const dz = z - pz;
    const { fx, fz, rx, rz } = viewBasis(yaw);
    const localRight = dx * rx + dz * rz;
    const localFwd = dx * fx + dz * fz;
    const scale = mapScale(w, h);
    return {
      x: w * 0.5 + localRight * scale,
      y: h * 0.5 - localFwd * scale
    };
  }

  /** Map click → world (inverse of worldToMap). */
  function mapToWorld(mx, my, w, h, px, pz, yaw) {
    const scale = mapScale(w, h);
    const localRight = (mx - w * 0.5) / scale;
    const localFwd = (h * 0.5 - my) / scale;
    const { fx, fz, rx, rz } = viewBasis(yaw);
    const dx = rx * localRight + fx * localFwd;
    const dz = rz * localRight + fz * localFwd;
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
    if (mx < 0 || my < 0 || mx > cssW || my > cssH) return null;
    const player = getPlayer?.() || lastPlayer;
    return mapToWorld(mx, my, cssW, cssH, player.x, player.z, cameraYaw());
  }

  function drawLandHint(w, h, px, pz, yaw) {
    const blobs = [
      { x: 0, z: 60, rx: 140, rz: 170, c: '#3f7a45' },
      { x: -220, z: 30, rx: 120, rz: 150, c: '#4a7c59' },
      { x: 200, z: -20, rx: 140, rz: 160, c: '#3d6b4f' },
      { x: 80, z: -160, rx: 45, rz: 40, c: '#457a52' }
    ];
    const scale = mapScale(w, h);
    // Ellipse rotation: angle of world +X in canvas space (from +canvas-x)
    const { rx, fx } = viewBasis(yaw);
    const ellipseRot = Math.atan2(-fx, rx);
    for (const b of blobs) {
      const p = worldToMap(b.x, b.z, w, h, px, pz, yaw);
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, b.rx * scale, b.rz * scale, ellipseRot, 0, Math.PI * 2);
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
    const yaw = cameraYaw();
    const face = avatarFacing();
    const px = player ? clamp(player.x, -half, half) : 0;
    const pz = player ? clamp(player.z, -half, half) : 0;
    lastPlayer = { x: px, z: pz };

    drawLandHint(cssW, cssH, px, pz, yaw);

    // View-aligned crosshair
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cssW * 0.5, 8);
    ctx.lineTo(cssW * 0.5, cssH - 8);
    ctx.moveTo(8, cssH * 0.5);
    ctx.lineTo(cssW - 8, cssH * 0.5);
    ctx.stroke();

    // Forward = camera look (matches 3D view "into the screen")
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.font = 'bold 8px Sora, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('FWD', cssW * 0.5, 12);

    const pins = getPins?.() || [];
    for (const pin of pins) {
      if (!Number.isFinite(pin.x) || !Number.isFinite(pin.z)) continue;
      const p = worldToMap(pin.x, pin.z, cssW, cssH, px, pz, yaw);
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = pin.color || '#4ade80';
      ctx.fill();
      ctx.strokeStyle = '#ecfdf5';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }

    const dest = getDestination?.();
    let dMap = null;
    if (dest && Number.isFinite(dest.x) && Number.isFinite(dest.z)) {
      dMap = worldToMap(dest.x, dest.z, cssW, cssH, px, pz, yaw);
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
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Chevron: avatar forward projected into camera view (NOT face-lookYaw —
    // that geographic formula mirrors left/right vs the Three.js camera).
    const faceFwdX = Math.sin(face);
    const faceFwdZ = Math.cos(face);
    const chevron = viewBearing(faceFwdX, faceFwdZ, yaw);
    ctx.save();
    ctx.translate(pMap.x, pMap.y);
    ctx.rotate(chevron);
    ctx.beginPath();
    ctx.moveTo(0, -8);
    ctx.lineTo(5.5, 7);
    ctx.lineTo(0, 3.5);
    ctx.lineTo(-5.5, 7);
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

  let holdId = null;
  let holdActive = false;

  function fireHold(e, phase) {
    if (e.pointerType === 'mouse' && e.button !== 0 && phase === 'start') return;
    e.preventDefault();
    e.stopPropagation();
    const world = worldFromEvent(e);
    if (!world) {
      if (phase === 'end') onHoldWorld?.(0, 0, { phase: 'end', source: 'minimap' });
      return;
    }
    if (onHoldWorld) onHoldWorld(world.x, world.z, { phase, source: 'minimap', pointerId: e.pointerId });
    else if (phase === 'start' && onTapWorld) onTapWorld(world.x, world.z, { source: 'minimap' });
  }

  function endHold(e) {
    if (!holdActive) return;
    if (e?.pointerId != null && holdId != null && e.pointerId !== holdId) return;
    fireHold(e || { pointerId: holdId, preventDefault() {}, stopPropagation() {} }, 'end');
    holdActive = false;
    holdId = null;
    try { canvas.releasePointerCapture?.(e?.pointerId); } catch { /* ignore */ }
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    holdId = e.pointerId;
    holdActive = true;
    try { canvas.setPointerCapture?.(e.pointerId); } catch { /* ignore */ }
    fireHold(e, 'start');
  }
  function onMove(e) {
    if (!holdActive || holdId == null || e.pointerId !== holdId) return;
    fireHold(e, 'move');
  }
  function onUp(e) {
    endHold(e);
  }
  // Ignore iOS long-press pointercancel; stop only when the finger actually lifts.
  function onCancel() { /* keep hold active */ }
  function onTouchMove(e) {
    if (!holdActive || !e.touches || e.touches.length !== 1) return;
    const t = e.touches[0];
    fireHold({
      pointerId: holdId,
      clientX: t.clientX,
      clientY: t.clientY,
      preventDefault() {},
      stopPropagation() {}
    }, 'move');
  }
  function onTouchEnd(e) {
    if (!holdActive) return;
    if (!e.touches || e.touches.length === 0) endHold({ pointerId: holdId, preventDefault() {}, stopPropagation() {} });
  }
  function onContext(e) { e.preventDefault(); }
  function onSelectStart(e) { e.preventDefault(); }

  hardenPlaySurface(canvas);
  canvas.style.cursor = 'crosshair';
  canvas.addEventListener('pointerdown', onDown, { passive: false, capture: true });
  canvas.addEventListener('pointermove', onMove, { passive: false, capture: true });
  canvas.addEventListener('pointerup', onUp, { passive: false, capture: true });
  canvas.addEventListener('pointercancel', onCancel, { passive: false, capture: true });
  canvas.addEventListener('lostpointercapture', onCancel);
  canvas.addEventListener('touchmove', onTouchMove, { passive: true, capture: true });
  canvas.addEventListener('touchend', onTouchEnd, { passive: false, capture: true });
  canvas.addEventListener('touchcancel', onTouchEnd, { passive: false, capture: true });
  canvas.addEventListener('contextmenu', onContext, { capture: true });
  canvas.addEventListener('selectstart', onSelectStart, { capture: true });

  return {
    update,
    resize() { update(0); },
    worldFromEvent,
    dispose() {
      canvas.removeEventListener('pointerdown', onDown, { capture: true });
      canvas.removeEventListener('pointermove', onMove, { capture: true });
      canvas.removeEventListener('pointerup', onUp, { capture: true });
      canvas.removeEventListener('pointercancel', onCancel, { capture: true });
      canvas.removeEventListener('lostpointercapture', onCancel);
      canvas.removeEventListener('touchmove', onTouchMove, { capture: true });
      canvas.removeEventListener('touchend', onTouchEnd, { capture: true });
      canvas.removeEventListener('touchcancel', onTouchEnd, { capture: true });
      canvas.removeEventListener('contextmenu', onContext, { capture: true });
      canvas.removeEventListener('selectstart', onSelectStart, { capture: true });
    }
  };
}
