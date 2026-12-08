// google/three-live Domain Kits (Architecture + Industrial) for Mini Terra props.
 // Vendored Apache-2.0 bundles under js/vendor/three-live/ (see NOTICE).
import * as THREE from './vendor/three/three.module.min.js';
import { installArchitectureKit } from './vendor/three-live/kit-architecture.js';
import { installIndustrialKit } from './vendor/three-live/kit-industrial.js';

let _kits = null;

/** Install Architecture + Industrial kits once; returns namespaces or null. */
export function getThreeLiveKits() {
  if (_kits) return _kits;
  try {
    const archInstall = installArchitectureKit(THREE);
    const indInstall = installIndustrialKit(THREE);
    const Architecture = archInstall?.Architecture || null;
    const Industrial = indInstall?.Industrial || null;
    if (!Architecture?.WallGeometry || !Industrial?.StorageTankGeometry) {
      _kits = null;
      return null;
    }
    _kits = { Architecture, Industrial, THREE };
    return _kits;
  } catch (err) {
    console.warn('[realm] three-live kits unavailable', err);
    _kits = null;
    return null;
  }
}

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.08,
    flatShading: !!opts.flatShading
  });
}

function mesh(geo, material, { cast = true, receive = true } = {}) {
  const m = new THREE.Mesh(geo, material);
  m.castShadow = cast;
  m.receiveShadow = receive;
  return m;
}

/**
 * Assemble a watertight AEC building from three-live Architecture parts.
 * Footprint uses game units (same scale as previous box buildings).
 */
export function buildKitBuilding({
  width = 10,
  depth = 10,
  height = 12,
  roofStyle = 'gable',
  facade = 0xd6d3d1,
  roofColor = 0x7f1d1d,
  accent = 0x1e3a5f
} = {}) {
  const kits = getThreeLiveKits();
  if (!kits) return null;
  const { Architecture } = kits;
  const g = new THREE.Group();
  g.name = 'kitBuilding';

  const wallH = Math.max(2.4, height * 0.72);
  const wallMat = mat(facade, { roughness: 0.82, metalness: 0.04 });
  const trimMat = mat(accent, { roughness: 0.55, metalness: 0.2 });
  const roofMat = mat(roofColor, { roughness: 0.58, metalness: 0.18 });
  const glassMat = mat(0x93c5fd, { roughness: 0.25, metalness: 0.35 });

  // Floor slab
  g.add(mesh(
    new Architecture.SlabGeometry({
      width: width + 0.4,
      depth: depth + 0.4,
      thickness: 0.28,
      origin: 'bottom'
    }),
    mat(0xa8a29e, { roughness: 0.9 }),
    { cast: false }
  ));

  const openingsLong = [];
  const winCount = Math.max(1, Math.floor(width / 3.2));
  for (let i = 0; i < winCount; i++) {
    const x = -width / 2 + (i + 0.5) * (width / winCount);
    openingsLong.push({
      x,
      sillHeight: Math.min(1.1, wallH * 0.28),
      width: Math.min(1.4, width / (winCount + 1) * 0.7),
      height: Math.min(1.8, wallH * 0.42),
      arch: i % 3 === 0 ? 'segmental' : 'none'
    });
  }
  // Center door on +Z facade
  const doorW = Math.min(1.4, width * 0.18);
  const doorH = Math.min(2.4, wallH * 0.55);
  const frontOpenings = [
    { x: 0, sillHeight: 0, width: doorW, height: doorH },
    ...openingsLong.filter((_, i) => Math.abs(openingsLong[i].x) > doorW)
  ];

  const longWallOpts = (openings) => ({
    length: width,
    height: wallH,
    thickness: Math.max(0.22, Math.min(0.45, width * 0.03)),
    baseboardHeight: 0.12,
    corniceHeight: 0.14,
    openings,
    origin: 'floor'
  });
  const shortWallOpts = {
    length: depth,
    height: wallH,
    thickness: Math.max(0.22, Math.min(0.45, depth * 0.03)),
    baseboardHeight: 0.12,
    corniceHeight: 0.14,
    openings: openingsLong.slice(0, Math.max(1, Math.floor(depth / 3.5))).map((o, i) => ({
      ...o,
      x: -depth / 2 + (i + 0.5) * (depth / Math.max(1, Math.floor(depth / 3.5)))
    })),
    origin: 'floor'
  };

  const front = mesh(new Architecture.WallGeometry(longWallOpts(frontOpenings)), wallMat);
  front.position.set(0, 0, depth / 2);
  g.add(front);

  const back = mesh(new Architecture.WallGeometry(longWallOpts(openingsLong)), wallMat);
  back.position.set(0, 0, -depth / 2);
  back.rotation.y = Math.PI;
  g.add(back);

  const left = mesh(new Architecture.WallGeometry(shortWallOpts), wallMat);
  left.position.set(-width / 2, 0, 0);
  left.rotation.y = Math.PI / 2;
  g.add(left);

  const right = mesh(new Architecture.WallGeometry(shortWallOpts), wallMat);
  right.position.set(width / 2, 0, 0);
  right.rotation.y = -Math.PI / 2;
  g.add(right);

  // Entry door leaf (decorative)
  try {
    const door = mesh(
      new Architecture.DoorGeometry({
        style: height > 16 ? 'arched' : 'panel-4',
        operation: 'swing',
        width: doorW,
        height: doorH,
        leaves: height > 18 ? 2 : 1,
        openFraction: 0.15,
        origin: 'floor'
      }),
      trimMat
    );
    door.position.set(0, 0, depth / 2 + 0.05);
    g.add(door);
  } catch { /* style fallback */ }

  // A couple of window inserts on the front facade for glass read
  for (const o of openingsLong.slice(0, 2)) {
    try {
      const win = mesh(
        new Architecture.WindowGeometry({
          style: o.arch === 'segmental' ? 'arched' : 'picture',
          width: o.width,
          height: o.height,
          origin: 'center'
        }),
        glassMat,
        { cast: false }
      );
      win.position.set(o.x, o.sillHeight + o.height / 2, depth / 2 + 0.06);
      g.add(win);
    } catch { /* ignore */ }
  }

  // Roof
  const roofH = Math.max(1.2, height - wallH);
  const style = roofStyle || (height > 20 ? 'flat-parapet' : height > 14 ? 'hip' : 'gable');
  const roof = mesh(
    new Architecture.RoofGeometry({
      style,
      width: width + 0.6,
      depth: depth + 0.6,
      height: style === 'flat-parapet' ? Math.min(1.2, roofH) : roofH,
      pitchDeg: style === 'shed' ? 16 : 32,
      origin: 'floor'
    }),
    roofMat
  );
  roof.position.y = wallH;
  g.add(roof);

  // Corner columns for taller civic look
  if (height >= 14) {
    const r = Math.max(0.18, Math.min(0.35, width * 0.025));
    for (const [cx, cz] of [
      [-width / 2 + 0.35, -depth / 2 + 0.35],
      [width / 2 - 0.35, -depth / 2 + 0.35],
      [-width / 2 + 0.35, depth / 2 - 0.35],
      [width / 2 - 0.35, depth / 2 - 0.35]
    ]) {
      try {
        const col = mesh(
          new Architecture.ColumnGeometry({
            style: height > 18 ? 'fluted' : 'doric',
            height: wallH,
            radius: r,
            origin: 'floor'
          }),
          trimMat
        );
        col.position.set(cx, 0, cz);
        g.add(col);
      } catch { /* ignore */ }
    }
  }

  return g;
}

/** Plaza civic kit: columns, railing, archway. */
export function buildPlazaKit(radius = 14) {
  const kits = getThreeLiveKits();
  if (!kits) return null;
  const { Architecture } = kits;
  const g = new THREE.Group();
  g.name = 'plazaKit';
  const stone = mat(0xd6d3d1, { roughness: 0.78 });
  const accent = mat(0x334155, { roughness: 0.55, metalness: 0.25 });

  try {
    const arch = mesh(
      new Architecture.ArchwayGeometry({
        profile: 'semicircular',
        span: 5.2,
        height: 5.4,
        pierWidth: 0.7,
        depth: 1.5,
        keystone: true,
        impost: true,
        origin: 'floor'
      }),
      stone
    );
    arch.position.set(0, 0, radius * 0.55);
    g.add(arch);
  } catch { /* ignore */ }

  const n = 8;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    try {
      const col = mesh(
        new Architecture.ColumnGeometry({
          style: i % 2 ? 'tuscan' : 'doric',
          height: 4.8,
          radius: 0.28,
          origin: 'floor'
        }),
        stone
      );
      col.position.set(Math.cos(a) * (radius - 2.2), 0, Math.sin(a) * (radius - 2.2));
      g.add(col);
    } catch { /* ignore */ }
  }

  try {
    const rail = mesh(
      new Architecture.RailingGeometry({
        style: 'baluster',
        length: radius * 1.15,
        height: 1.05,
        origin: 'floor'
      }),
      accent,
      { cast: false }
    );
    // South of the plaza this railing sat in the spawn camera. Park it on the side.
    rail.position.set(-(radius - 1.4), 0, 4);
    rail.rotation.y = Math.PI / 2;
    g.add(rail);
  } catch { /* ignore */ }

  return g;
}

/** Industrial yard: tanks, racks, barriers, conveyor. */
export function buildIndustrialYard({ scale = 1 } = {}) {
  const kits = getThreeLiveKits();
  if (!kits) return null;
  const { Industrial } = kits;
  const g = new THREE.Group();
  g.name = 'industrialYard';
  const steel = mat(0xcbd5e1, { roughness: 0.28, metalness: 0.55 });
  const warn = mat(0xfacc15, { roughness: 0.4, metalness: 0.45 });
  const orange = mat(0xfb923c, { roughness: 0.42, metalness: 0.48 });

  const add = (obj, x, z, rotY = 0) => {
    if (!obj) return;
    obj.position.set(x * scale, 0, z * scale);
    obj.rotation.y = rotY;
    obj.scale.setScalar(scale);
    g.add(obj);
  };

  try {
    add(mesh(new Industrial.StorageTankGeometry({
      kind: 'flat-api650', radius: 2.4, shellHeight: 3.2, manway: true, origin: 'floor'
    }), steel), 0, 0);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.StorageTankGeometry({
      kind: 'vertical-dished', radius: 1.1, shellHeight: 2.4, legHeight: 0.9, manway: true, origin: 'floor'
    }), steel), 6.5, 2.5);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.StorageTankGeometry({
      kind: 'cone-hopper', radius: 1.3, shellHeight: 2.2, hopperHeight: 1.2, legHeight: 1.0, origin: 'floor'
    }), mat(0xe2e8f0, { roughness: 0.35, metalness: 0.5 })), -6, 1.5);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.PalletRackGeometry({
      bays: 3, levels: 3, bayWidth: 2.4, depth: 1.1, height: 4.2, origin: 'floor'
    }), orange), 2, -7, Math.PI / 2);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.ConveyorGeometry({
      kind: 'roller', length: 8, width: 0.9, height: 0.9, sideGuides: true, origin: 'floor'
    }), mat(0x94a3b8, { roughness: 0.3, metalness: 0.5 })), -2, -5.5);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.SafetyBarrierGeometry({
      kind: 'guardrail-double', length: 10, height: 1.0, origin: 'floor'
    }), warn), 0, 5.5);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.SafetyBarrierGeometry({
      kind: 'bollard', height: 1.1, postRadius: 0.1, origin: 'floor'
    }), orange), 5, 5);
  } catch { /* ignore */ }
  try {
    add(mesh(new Industrial.IndustrialLadderGeometry({
      height: 4.5, width: 0.55, includeCage: true, cageStartHeight: 1.5, origin: 'floor'
    }), warn), 2.6, 0.2);
  } catch { /* ignore */ }

  return g;
}

/** Harbor rail + bollards along a dock edge. */
export function buildDockKit() {
  const kits = getThreeLiveKits();
  if (!kits) return null;
  const { Architecture, Industrial } = kits;
  const g = new THREE.Group();
  g.name = 'dockKit';
  const wood = mat(0x78716c, { roughness: 0.88 });
  const warn = mat(0xfacc15, { roughness: 0.4, metalness: 0.4 });

  try {
    const slab = mesh(
      new Architecture.SlabGeometry({ width: 18, depth: 8, thickness: 0.35, origin: 'bottom' }),
      wood,
      { cast: false }
    );
    g.add(slab);
  } catch { /* ignore */ }

  try {
    const rail = mesh(
      new Architecture.RailingGeometry({
        style: 'horizontal-bar',
        length: 16,
        height: 1.05,
        origin: 'floor'
      }),
      warn,
      { cast: false }
    );
    rail.position.set(0, 0, -3.6);
    g.add(rail);
  } catch { /* ignore */ }

  for (const x of [-6, -2, 2, 6]) {
    try {
      const bollard = mesh(new Industrial.SafetyBarrierGeometry({
        kind: 'bollard', height: 0.95, postRadius: 0.09, origin: 'floor'
      }), warn);
      bollard.position.set(x, 0, 2.8);
      g.add(bollard);
    } catch { /* ignore */ }
  }

  return g;
}
