// One photoreal clearing. Spark 0.1.10 stays on Three r164.
// Spark 2's LoD stream needs Three r179+, which would break the vendored three-vrm build.
import * as THREE from './vendor/three/three.module.min.js';
import { createCollisionWorld } from './realm-collision.js';

const SPLAT_URL = 'assets/realm/forest-relics.sog';
const GROUND_URL = 'assets/realm/forest-relics-ground.json';

const LOW_SPLATS = 120000;
const SOFTWARE_SPLATS = 52000;

function rendererName(renderer) {
  const gl = renderer?.getContext?.();
  const ext = gl?.getExtension?.('WEBGL_debug_renderer_info');
  if (!ext || !gl) return '';
  return String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
}

export function splatBudget(env, renderer) {
  const root = env || (typeof window !== 'undefined' ? window : globalThis);
  const params = new URLSearchParams(root.location?.search || '');
  if (params.get('splat') === 'full') return Number.POSITIVE_INFINITY;
  if (/swiftshader|llvmpipe|softpipe|software/i.test(rendererName(renderer))) return SOFTWARE_SPLATS;
  if (params.get('splat') === 'low') return LOW_SPLATS;
  const nav = root.navigator;
  if (nav?.connection?.saveData) return LOW_SPLATS;
  if (typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 4) return LOW_SPLATS;
  return Number.POSITIVE_INFINITY;
}

function splatScaleScore(word) {
  const x = word & 255;
  const y = (word >> 8) & 255;
  const z = (word >> 16) & 255;
  return x > y ? (x > z ? x : z) : (y > z ? y : z);
}

export function keepLargestSplats(packed, cap = LOW_SPLATS) {
  const src = packed?.packedArray;
  const total = packed?.numSplats || 0;
  if (!src || total <= cap) return total;
  const order = new Array(total);
  for (let i = 0; i < total; i++) order[i] = i;
  order.sort((a, b) => splatScaleScore(src[b * 4 + 3]) - splatScaleScore(src[a * 4 + 3]));
  const tmp = new Uint32Array(cap * 4);
  for (let i = 0; i < cap; i++) {
    const from = order[i] * 4;
    const to = i * 4;
    tmp[to] = src[from];
    tmp[to + 1] = src[from + 1];
    tmp[to + 2] = src[from + 2];
    tmp[to + 3] = src[from + 3];
  }
  src.set(tmp);
  packed.numSplats = cap;
  packed.needsUpdate = true;
  return cap;
}

export function keepForestSplats(packed, cap = SOFTWARE_SPLATS, largeShare = 0.22) {
  const src = packed?.packedArray;
  const total = packed?.numSplats || 0;
  if (!src || total <= cap) return total;
  const largeCount = Math.min(cap, Math.max(6000, Math.round(cap * largeShare)));
  const order = new Array(total);
  for (let i = 0; i < total; i++) order[i] = i;
  order.sort((a, b) => splatScaleScore(src[b * 4 + 3]) - splatScaleScore(src[a * 4 + 3]));
  const chosen = new Set();
  const picked = [];
  for (let i = 0; i < largeCount; i++) {
    chosen.add(order[i]);
    picked.push(order[i]);
  }
  const rest = cap - picked.length;
  const stride = total / Math.max(1, rest);
  for (let i = 0; picked.length < cap && i < total; i++) {
    const idx = Math.min(total - 1, Math.floor(i * stride));
    if (chosen.has(idx)) continue;
    chosen.add(idx);
    picked.push(idx);
  }
  for (let i = 0; picked.length < cap && i < total; i++) {
    if (chosen.has(i)) continue;
    chosen.add(i);
    picked.push(i);
  }
  const tmp = new Uint32Array(picked.length * 4);
  for (let i = 0; i < picked.length; i++) {
    const from = picked[i] * 4;
    tmp[i * 4] = src[from];
    tmp[i * 4 + 1] = src[from + 1];
    tmp[i * 4 + 2] = src[from + 2];
    tmp[i * 4 + 3] = src[from + 3];
  }
  src.set(tmp);
  packed.numSplats = picked.length;
  packed.needsUpdate = true;
  return picked.length;
}

export function thinPackedSplats(packed, cap = LOW_SPLATS) {
  const src = packed?.packedArray;
  const total = packed?.numSplats || 0;
  if (!src || total <= cap) return total;
  const stride = total / cap;
  for (let i = 0; i < cap; i++) {
    const from = Math.min(total - 1, Math.floor(i * stride)) * 4;
    const to = i * 4;
    if (from === to) continue;
    src[to] = src[from];
    src[to + 1] = src[from + 1];
    src[to + 2] = src[from + 2];
    src[to + 3] = src[from + 3];
  }
  packed.numSplats = cap;
  packed.needsUpdate = true;
  return cap;
}

export function weakSplatDevice(env, renderer) {
  return Number.isFinite(splatBudget(env, renderer));
}

export function prefersSplatZone(env) {
  const root = env || (typeof window !== 'undefined' ? window : globalThis);
  const params = new URLSearchParams(root.location?.search || '');
  if (params.get('splat') === 'off') return false;
  if (params.get('splat') === 'on') return true;
  const nav = root.navigator;
  if (nav?.connection?.saveData) return false;
  if (typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 2) return false;
  const canvas = root.document?.createElement?.('canvas');
  if (canvas && !canvas.getContext?.('webgl2')) return false;
  return true;
}

function heightSampler(ground) {
  const { origin, cell, nx, nz, heights } = ground;
  return (x, z) => {
    const fx = (x - origin[0]) / cell;
    const fz = (z - origin[1]) / cell;
    const x0 = Math.max(0, Math.min(nx - 1, Math.floor(fx)));
    const z0 = Math.max(0, Math.min(nz - 1, Math.floor(fz)));
    const x1 = Math.min(nx - 1, x0 + 1);
    const z1 = Math.min(nz - 1, z0 + 1);
    const tx = Math.max(0, Math.min(1, fx - x0));
    const tz = Math.max(0, Math.min(1, fz - z0));
    const h00 = heights[z0 * nx + x0];
    const h10 = heights[z0 * nx + x1];
    const h01 = heights[z1 * nx + x0];
    const h11 = heights[z1 * nx + x1];
    return h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
  };
}

function buildWorld(ground, relics, exitMarker) {
  const collision = createCollisionWorld();
  const radius = ground.radius || 8;
  for (const box of ground.obstacles || []) {
    collision.addCylinder(box.x, box.z, box.r, box.h, box.y || 0, null);
  }
  const sample = heightSampler(ground);
  return {
    root: null,
    markers: { exit: exitMarker },
    relics,
    collision,
    trainingDummy: null,
    playRadius: radius,
    config: { spawn: ground.spawn || { x: 0, z: -2 } },
    sampleHeight: sample,
    groundY: sample,
    clampToWorld(x, z) {
      const d = Math.hypot(x, z);
      if (d <= radius || d < 1e-6) return { x, z };
      const s = radius / d;
      return { x: x * s, z: z * s };
    },
    update() {}
  };
}

export async function createSplatZone({ scene, renderer, onProgress } = {}) {
  onProgress?.(0.05, 'Fetching the forest clearing');
  const [groundRes, sparkMod] = await Promise.all([
    fetch(GROUND_URL),
    import('@sparkjsdev/spark')
  ]);
  if (!groundRes.ok) throw new Error(`Splat ground ${groundRes.status}`);
  const ground = await groundRes.json();
  const { SplatMesh, SparkRenderer } = sparkMod;
  if (renderer && typeof renderer.readRenderTargetPixelsAsync !== 'function') {
    renderer.readRenderTargetPixelsAsync = function(target, x, y, width, height, buffer) {
      this.readRenderTargetPixels(target, x, y, width, height, buffer);
      return Promise.resolve(buffer);
    };
  }
  onProgress?.(0.2, 'Reading the compressed forest');
  const splat = new SplatMesh({
    url: SPLAT_URL,
    onLoad: () => onProgress?.(0.85, 'Placing the clearing')
  });
  if (ground.rotateX) splat.rotation.x = ground.rotateX * Math.PI / 180;
  if (ground.scale) splat.scale.setScalar(ground.scale);
  const group = new THREE.Group();
  group.name = 'forest-clearing';
  group.add(splat);
  group.visible = false;

  const spark = new SparkRenderer({ renderer });
  if (spark.defaultView) {
    // Resort only after a real step or turn. A 1 cm threshold sorts every
    // walking frame and stalls a software renderer.
    spark.defaultView.sortDistance = 2.5;
    spark.defaultView.sortCoorient = 0.8;
  }
  spark.name = 'spark-renderer';
  scene.add(spark);
  scene.add(group);

  const relics = (ground.relics || []).map((spot, i) => {
    const relic = new THREE.Group();
    const y = heightSampler(ground)(spot.x, spot.z);
    relic.position.set(spot.x, y, spot.z);
    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfff4c4,
        emissive: 0xfbbf24,
        emissiveIntensity: 1.4,
        roughness: 0.25
      })
    );
    gem.position.y = 1.05;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.16, 2.4, 8),
      new THREE.MeshBasicMaterial({ color: 0xfde68a, transparent: true, opacity: 0.45, depthWrite: false })
    );
    beam.position.y = 1.2;
    relic.add(gem, beam);
    relic.userData = { id: `clearing_relic_${i}`, taken: false, bob: i, gem };
    relic.traverse((obj) => { obj.frustumCulled = false; });
    group.add(relic);
    return relic;
  });

  const exit = new THREE.Group();
  exit.name = 'clearing-exit';
  const exitSpot = ground.exit || { x: 0, z: -3 };
  const exitY = heightSampler(ground)(exitSpot.x, exitSpot.z);
  exit.position.set(exitSpot.x, exitY, exitSpot.z);
  exit.userData = { id: 'splat-exit', label: 'Exit ring', kind: 'splat-exit' };
  const exitRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.35, 0.14, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  exitRing.rotation.x = Math.PI / 2;
  exitRing.position.y = 0.12;
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.28, 7.2, 10),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.72,
      depthWrite: false
    })
  );
  beacon.name = 'exit-beacon';
  beacon.position.y = 3.7;
  exit.add(exitRing, beacon);
  exit.traverse((obj) => { obj.frustumCulled = false; });
  group.add(exit);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.55, 20),
    new THREE.ShadowMaterial({ opacity: 0.45 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  shadow.receiveShadow = true;
  shadow.name = 'splat-shadow';
  shadow.visible = false;

  await splat.initialized;
  const budget = splatBudget(undefined, renderer);
  if (Number.isFinite(budget) && splat.packedSplats) {
    const cap = keepForestSplats(splat.packedSplats, budget);
    splat.numSplats = cap;
    splat.updateVersion?.();
  }
  onProgress?.(1, 'Clearing ready');
  const world = buildWorld(ground, relics, exit);
  return {
    group,
    spark,
    splat,
    shadow,
    world,
    ground,
    count: ground.count || splat.packedSplats?.numSplats || 0
  };
}
