// Mini Terra — ~1/100 Earth-scale playable planet surface (continents, oceans, biomes).
// Flat tangent map: 1 world unit ≈ 0.5 km → ~400 km span ≈ Earth circumference / 100.
import * as THREE from './vendor/three/three.module.min.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import {
  grassTexture, waterTexture, paverTexture, canvasTexture, lcg
} from './city-gfx.js';
import {
  getThreeLiveKits,
  buildKitBuilding,
  buildPlazaKit,
  buildIndustrialYard,
  buildDockKit
} from './realm-three-live.js';
import { createCollisionWorld } from './realm-collision.js';

export const REALM_LIGHTING = Object.freeze({
  sun: 1.72,
  hemi: 0.32,
  ambient: 0.11,
  rim: 0.35
});

function yieldFrame() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** One draw per material, in the group's local space. Falls back to the original group. */
function collapseToMaterials(root) {
  if (!root?.isObject3D) return root;
  const meshes = [];
  root.traverse((obj) => { if (obj.isMesh && obj.geometry) meshes.push(obj); });
  if (meshes.length < 3) return root;
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map();
  for (const obj of meshes) {
    let geo = null;
    try { geo = obj.geometry.clone(); } catch { return root; }
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld));
    const key = obj.material?.uuid || 'm';
    if (!buckets.has(key)) buckets.set(key, { mat: obj.material, geos: [] });
    buckets.get(key).geos.push(geo);
  }
  const out = new THREE.Group();
  out.name = root.name || 'collapsed';
  for (const { mat, geos } of buckets.values()) {
    let merged = null;
    try { merged = mergeGeometries(geos, false); } catch { merged = null; }
    geos.forEach((g) => g.dispose?.());
    if (!merged) return root;
    if (mat) mat.userData.fadeOk = true;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out.children.length ? out : root;
}

function rockTexture() {
  const rand = lcg(71);
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#6b7280';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${90 + rand() * 40},${95 + rand() * 35},${100 + rand() * 30},${0.15 + rand() * 0.25})`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 8 + rand() * 40, 6 + rand() * 28, rand() * 3, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,.08)' : 'rgba(0,0,0,.12)';
      ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
    }
  });
}

function sandTexture() {
  const rand = lcg(53);
  return canvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#d2b48c';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 28; i++) {
      ctx.fillStyle = `rgba(${200 + rand() * 40},${170 + rand() * 30},${120 + rand() * 20},${0.08 + rand() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, 20 + rand() * 50, 8 + rand() * 18, rand() * 3, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 2200; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,240,200,.14)' : 'rgba(120,90,50,.1)';
      ctx.fillRect(rand() * w, rand() * h, 1.2, 1.2);
    }
  });
}

function skyTexture() {
  return canvasTexture(4, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#1e3a5f');
    g.addColorStop(0.35, '#3b82c4');
    g.addColorStop(0.62, '#7ec8e3');
    g.addColorStop(0.82, '#c4e4f2');
    g.addColorStop(1, '#e8f4ef');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }, { repeat: false, anisotropy: 1 });
}

/** Keep the player well inside the terrain disc so the sea rim stays in the fog. */
export const PLAY_RADIUS = 130;

export const PLANET_META = {
  name: 'Mini Terra',
  earthScale: 0.01,
  // Playable map spans ~400 km equivalent
  kmPerUnit: 0.5,
  size: 800
};

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
function noise2(x, z) {
  const xi = Math.floor(x); const zi = Math.floor(z);
  const xf = x - xi; const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi); const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1); const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z, oct = 5) {
  let amp = 0.5; let freq = 1; let sum = 0;
  for (let i = 0; i < oct; i++) {
    sum += amp * noise2(x * freq, z * freq);
    amp *= 0.5; freq *= 2.03;
  }
  return sum;
}

/** Soft continent masks (Americas-like west, Afro-Eurasia-like east, home continent). */
function continentMask(x, z) {
  // Home continent around spawn — stretched north so mountains/shrine stay inland
  const home = Math.exp(-((x / 140) ** 2) - (((z - 60) / 170) ** 2));
  const west = Math.exp(-(((x + 220) / 120) ** 2) - (((z - 30) / 150) ** 2));
  const east = Math.exp(-(((x - 200) / 140) ** 2) - (((z + 20) / 160) ** 2));
  const archipelago = Math.exp(-(((x - 80) / 45) ** 2) - (((z + 160) / 40) ** 2));
  const land = clamp(home * 1.35 + west * 1.05 + east * 1.05 + archipelago * 0.75, 0, 1);
  const coast = smoothstep(0.18, 0.42, land);
  return { land: coast, raw: land, home, west, east };
}

export function sampleBiomes(x, z) {
  const { land, home, west, east } = continentMask(x, z);
  const n = fbm(x * 0.012, z * 0.012);
  const ridge = fbm(x * 0.018 + 40, z * 0.018 - 12, 4);
  // Explicit mountain belt north of capital + ridge noise (shrine ~z92)
  const rangeBand = smoothstep(70, 95, z) * (1 - smoothstep(170, 240, z)) * (1 - smoothstep(70, 120, Math.abs(x)));
  const mountain = land * clamp(
    rangeBand * 1.4 + smoothstep(0.58, 0.8, ridge) * (0.45 + home * 0.35 + east * 0.25),
    0,
    1.5
  );
  const forest = land * (1 - mountain * 0.85) * (
    smoothstep(0.32, 0.68, n) * (0.45 + home * 0.4 + east * 0.25)
    + Math.exp(-(((x - 120) / 55) ** 2) - (((z - 30) / 45) ** 2)) * 1.1
  );
  const desert = land * (1 - mountain) * (1 - forest * 0.7) * smoothstep(0.5, 0.78, fbm(x * 0.016 + 9, z * 0.016)) * (0.3 + west * 0.5);
    // Authored lake basins (dock landmark — matches closer world.json dock)
  const lakeBasin = Math.exp(-(((x + 32) / 30) ** 2) - (((z - 42) / 26) ** 2));
  const lake = land * (1 - mountain) * clamp(lakeBasin * 1.6 + Math.exp(-((n - 0.4) ** 2) / 0.014) * 0.35, 0, 1.4);
  const river = land * Math.exp(-((Math.sin(x * 0.035) * 36 + z * 0.3 - 20) ** 2) / 110) * 0.75;
  const city = land * (1 - mountain) * (1 - desert * 0.65) * (
    Math.exp(-(x * x + (z - 8) * (z - 8)) / 1100) * 1.35
    + Math.exp(-(((x - 150) ** 2) + ((z + 30) ** 2)) / 1600) * 0.7
    + Math.exp(-(((x + 160) ** 2) + ((z - 40) ** 2)) / 1700) * 0.65
  );
  const sea = Math.max(0, 1 - land);
  let beach = land * sea * 3.5;
  beach = clamp(beach, 0, 1) * (1 - mountain);

  let weights = { mountain, forest, desert, lake, river, city, sea, beach };
  let sum = 0;
  for (const k of Object.keys(weights)) sum += Math.max(0, weights[k]);
  sum = Math.max(1e-5, sum);
  for (const k of Object.keys(weights)) weights[k] = Math.max(0, weights[k]) / sum;
  return weights;
}

export function sampleHeight(x, z) {
  const b = sampleBiomes(x, z);
  const n = fbm(x * 0.02, z * 0.02);
  const ridge = fbm(x * 0.03 + 3, z * 0.03 - 5, 4);
  let h = 0;
  h += b.sea * (-4.5 + n * 0.5);
  h += b.beach * (0.15 + n * 0.2);
  h += b.city * (0.5 + n * 1.1);
  h += b.forest * (1.4 + n * 4.2);
  h += b.desert * (0.8 + n * 2.0);
  h += b.lake * (-1.8 + n * 0.25);
  h += b.river * (-0.9);
  h += b.mountain * (8 + ridge * 28 + Math.abs(z) * 0.01);
  // Capital plaza flatten
  const plaza = 1 - smoothstep(0, 28, Math.hypot(x, z));
  h = lerp(h, 0.2, plaza * 0.95);
  return h;
}

export function dominantBiome(x, z) {
  const b = sampleBiomes(x, z);
  let best = 'sea'; let score = -1;
  for (const [k, v] of Object.entries(b)) {
    if (v > score) { score = v; best = k; }
  }
  return best;
}

function terrainColor(x, z, h) {
  const b = sampleBiomes(x, z);
  const c = new THREE.Color(0x3f7a45);
  c.lerp(new THREE.Color(0x1b4f72), b.sea);
  c.lerp(new THREE.Color(0xd2b48c), b.beach);
  c.lerp(new THREE.Color(0xc2b280), b.desert);
  c.lerp(new THREE.Color(0x2f6b3a), b.forest);
  c.lerp(new THREE.Color(0x6b7280), b.mountain);
  c.lerp(new THREE.Color(0xe7e5e4), b.mountain * clamp((h - 18) / 20, 0, 1));
  c.lerp(new THREE.Color(0x8a9aaa), b.city * 0.55);
  c.lerp(new THREE.Color(0x3a7d5a), b.lake * 0.2);
  const n = (fbm(x * 0.08, z * 0.08) - 0.5) * 0.07;
  c.offsetHSL(0, 0, n);
  return c;
}

function makeBuilding(w, d, h, maps, opts = {}) {
  const roofStyles = ['gable', 'hip', 'shed', 'mansard', 'flat-parapet', 'gambrel'];
  const kit = buildKitBuilding({
    width: w,
    depth: d,
    height: h,
    roofStyle: opts.roofStyle || roofStyles[Math.abs(Math.floor(w + h)) % roofStyles.length],
    facade: opts.facade || 0xd6d3d1,
    roofColor: opts.roofColor || 0x7f1d1d,
    accent: opts.accent || 0x334155
  });
  if (kit) return kit;

  const mat = new THREE.MeshStandardMaterial({
    map: maps?.map || null,
    color: maps?.map ? 0xffffff : 0xd6d3d1,
    roughness: 0.78,
    metalness: 0.08
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.geometry.translate(0, h / 2, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Build Mini Terra into the scene.
 */
function addGuidePerson(parent) {
  const person = new THREE.Group();
  person.name = 'realm-guide';
  const robe = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.42, 0.95, 6, 12),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 })
  );
  robe.position.y = 1.2;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.3, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf3c7a5, roughness: 0.55 })
  );
  head.position.y = 1.95;
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
  );
  hair.position.y = 2.08;
  hair.scale.set(1, 0.65, 1);
  person.add(robe, head, hair);
  // Stand on the near side of the beam so the figure is what you see from spawn.
  person.position.set(0, 0, -1.5);
  parent.add(person);
}

function buildTrainingDummy() {
  const trainingDummy = new THREE.Group();
  trainingDummy.name = 'trainingDummy';
  const wood = new THREE.MeshToonMaterial({ color: 0x8a5a32 });
  const pad = new THREE.MeshToonMaterial({ color: 0xf3d2b0 });
  const band = new THREE.MeshToonMaterial({ color: 0xd4564e });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.16, 18), wood);
  base.position.y = 0.08;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 1.7, 12), wood);
  post.position.y = 0.95;
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), pad);
  torso.scale.set(1.15, 0.95, 0.72);
  torso.position.y = 1.35;
  const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.4, 0.16, 16), band);
  wrap.position.y = 1.32;
  wrap.scale.set(1.05, 1, 0.78);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), wood);
  cap.position.y = 1.92;
  const pegL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.28, 8), wood);
  pegL.rotation.z = Math.PI / 2;
  pegL.position.set(-0.42, 1.42, 0);
  const pegR = pegL.clone();
  pegR.position.x = 0.42;
  const hpBack = new THREE.Mesh(
    new THREE.BoxGeometry(1.5, 0.18, 0.08),
    new THREE.MeshBasicMaterial({ color: 0x5c3a2e })
  );
  hpBack.position.y = 2.35;
  const hpFill = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.12, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x4ade80 })
  );
  hpFill.geometry.translate(0.7, 0, 0);
  hpFill.position.set(-0.7, 2.35, 0.04);
  hpFill.name = 'dummyHpFill';
  trainingDummy.add(base, post, torso, wrap, cap, pegL, pegR, hpBack, hpFill);
  trainingDummy.traverse((obj) => {
    obj.frustumCulled = false;
    if (obj.isMesh) obj.castShadow = true;
  });
  trainingDummy.userData = { hp: 3, maxHp: 3, hits: 0, radius: 1.6 };
  return trainingDummy;
}

export async function createRealmWorld({ scene, worldConfig = null, onProgress = null } = {}) {
  const report = async (amount, label) => {
    onProgress?.(amount, label);
    await yieldFrame();
  };
  await report(0.04, 'Shaping the land');
  const WORLD_SIZE = worldConfig?.size || PLANET_META.size;
  const HALF = WORLD_SIZE / 2;
  const SEG = worldConfig?.segment || 192;
  const chunkSize = worldConfig?.chunkSize || 96;

  const root = new THREE.Group();
  root.name = 'miniTerra';
  scene.add(root);
  const collision = createCollisionWorld();

  // Sky dome + atmospheric fog
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(HALF * 1.6, 48, 24),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false })
  );
  sky.position.y = 40;
  root.add(sky);
  scene.background = new THREE.Color(0x87b8d8);
  scene.fog = new THREE.FogExp2(0xb7d4e4, 0.012);

  // Key 1.72 against fill 0.32 + 0.11 is 4:1. The cool rim stays.
  const hemi = new THREE.HemisphereLight(0xc9e4ff, 0x4a5d3a, REALM_LIGHTING.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, REALM_LIGHTING.sun);
  sun.position.set(-140, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  const shadowSpan = 28;
  sun.shadow.camera.left = -shadowSpan;
  sun.shadow.camera.right = shadowSpan;
  sun.shadow.camera.top = shadowSpan;
  sun.shadow.camera.bottom = -shadowSpan;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 120;
  root.add(sun);
  root.add(sun.target);
  let shadowX = 0;
  let shadowZ = 0;
  function updateShadow(x, y, z) {
    if (Math.hypot(x - shadowX, z - shadowZ) < 6) return;
    shadowX = x;
    shadowZ = z;
    sun.target.position.set(x, y, z);
    sun.position.set(x - 24, y + 48, z + 18);
    sun.target.updateMatrixWorld();
    sun.shadow.camera.updateProjectionMatrix();
  }
  updateShadow(0, 2, 0);
  root.add(new THREE.AmbientLight(0xe8f0ff, REALM_LIGHTING.ambient));
  const rim = new THREE.DirectionalLight(0xa5d8ff, REALM_LIGHTING.rim);
  rim.position.set(100, 40, -120);
  root.add(rim);

  // Textured terrain with biome-aware tinting
  const grass = grassTexture();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(1, 1);
  grass.anisotropy = 8;
  const rock = rockTexture();
  rock.wrapS = rock.wrapT = THREE.RepeatWrapping;
  rock.repeat.set(1, 1);
  const sand = sandTexture();
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
  sand.repeat.set(1, 1);

  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const uvs = geo.attributes.uv;
  const gridN = SEG + 1;
  const heightGrid = new Float32Array(gridN * gridN);
  const batch = 4500;
  for (let start = 0; start < pos.count; start += batch) {
    const end = Math.min(pos.count, start + batch);
    for (let i = start; i < end; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = sampleHeight(x, z);
      pos.setY(i, h);
      const gx = Math.max(0, Math.min(SEG, Math.round(((x + HALF) / WORLD_SIZE) * SEG)));
      const gz = Math.max(0, Math.min(SEG, Math.round(((z + HALF) / WORLD_SIZE) * SEG)));
      heightGrid[gz * gridN + gx] = h;
      const col = terrainColor(x, z, h);
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
      // One tile per 16 world units. Do not also set material.repeat or the grass speckle tiles thousands of times.
      uvs.setXY(i, (x + HALF) / 4, (z + HALF) / 4);
    }
    await report(0.08 + 0.32 * (end / pos.count), 'Painting biomes');
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: grass,
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.03
    })
  );
  terrain.receiveShadow = true;
  root.add(terrain);

  // Desert / mountain overlay patches (extra mesh islands for material variety)
  const sandMat = new THREE.MeshStandardMaterial({
    map: sand, color: 0xe8d4a8, roughness: 0.95, metalness: 0.02, transparent: true, opacity: 0.85
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: rock, color: 0x9ca3af, roughness: 0.9, metalness: 0.06, transparent: true, opacity: 0.8
  });
  for (const [cx, cz, r, mat] of [
    [-200, 40, 55, sandMat], [40, 210, 48, rockMat], [180, -40, 40, sandMat]
  ]) {
    const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 28), mat);
    patch.rotation.x = -Math.PI / 2;
    patch.position.set(cx, sampleHeight(cx, cz) + 0.08, cz);
    patch.receiveShadow = true;
    root.add(patch);
  }

  // Global ocean disc under continents
  const oceanTex = waterTexture();
  oceanTex.wrapS = oceanTex.wrapT = THREE.RepeatWrapping;
  oceanTex.repeat.set(48, 48);
  oceanTex.anisotropy = 8;
  const ocean = new THREE.Mesh(
    new THREE.CircleGeometry(HALF * 1.15, 128),
    new THREE.MeshStandardMaterial({
      map: oceanTex,
      color: 0x0e4d68,
      transparent: true,
      opacity: 0.9,
      roughness: 0.12,
      metalness: 0.55,
      depthWrite: false,
      envMapIntensity: 1.2
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -1.15;
  root.add(ocean);

  // Major inland lakes
  const lakeMat = new THREE.MeshStandardMaterial({
    map: oceanTex,
    color: 0x2a7a96,
    transparent: true,
    opacity: 0.86,
    roughness: 0.22,
    metalness: 0.35,
    depthWrite: false
  });
  const lakeSurfaces = [];
  for (const [lx, lz, r] of [[-32, 42, 26], [120, -60, 22], [-150, -20, 18]]) {
    const surface = sampleHeight(lx, lz) + 0.15;
    const lake = new THREE.Mesh(new THREE.CircleGeometry(r, 24), lakeMat.clone());
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(lx, surface - 0.05, lz);
    root.add(lake);
    lakeSurfaces.push({ x: lx, z: lz, r, surface });
  }

  // Rivers as ribbons
  const riverMat = new THREE.MeshStandardMaterial({
    color: 0x3a8fb0, transparent: true, opacity: 0.8, roughness: 0.2, metalness: 0.4, depthWrite: false
  });
  for (const path of [
    [[-20, 80], [-10, 40], [0, 10], [8, -30], [20, -80]],
    [[100, 40], [80, 10], [60, -20], [40, -50]]
  ]) {
    for (let i = 0; i < path.length - 1; i++) {
      const [x0, z0] = path[i]; const [x1, z1] = path[i + 1];
      const dx = x1 - x0; const dz = z1 - z0;
      const len = Math.hypot(dx, dz);
      const ribbon = new THREE.Mesh(new THREE.PlaneGeometry(len, 7), riverMat);
      ribbon.rotation.x = -Math.PI / 2;
      ribbon.rotation.z = -Math.atan2(dz, dx);
      ribbon.position.set((x0 + x1) / 2, -0.15, (z0 + z1) / 2);
      root.add(ribbon);
    }
  }

  // Cities — google/three-live Architecture assemblies (box fallback)
  const paver = paverTexture();
  const cityGroup = new THREE.Group();
  const kitsReady = !!getThreeLiveKits();
  const facadePalette = [0xd6d3d1, 0xe7e5e4, 0xcbd5e1, 0xf5f5f4, 0xddd6fe];
  const roofPalette = [0x7f1d1d, 0x9a3412, 0x1e293b, 0x44403c, 0x334155, 0xb45309];
  const footprints = worldConfig?.buildings?.length ? worldConfig.buildings : [
    [14, 12, 12, 10, 18], [22, -10, 10, 12, 24], [-18, 16, 11, 11, 16],
    [30, 20, 9, 9, 28], [-10, -18, 14, 10, 12], [8, 28, 8, 10, 20],
    [-26, -8, 10, 9, 14], [36, 4, 9, 11, 18], [18, 40, 8, 8, 22],
    [-35, 25, 10, 10, 15], [140, -25, 12, 10, 20], [155, -35, 9, 9, 26],
    [-155, 35, 11, 10, 17], [-170, 45, 8, 9, 21]
  ];
  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    const [bx, bz, w, d, h] = fp;
    const baseY = sampleHeight(bx, bz);
    let built = makeBuilding(w, d, h, null, {
      facade: facadePalette[i % facadePalette.length],
      roofColor: roofPalette[i % roofPalette.length]
    });
    built = collapseToMaterials(built);
    built.position.set(bx, baseY, bz);
    built.traverse((obj) => { if (obj.isMesh) obj.castShadow = false; });
    cityGroup.add(built);
    collision.addBox(bx, bz, w + 1.2, d + 1.2, h + 1.5, baseY, built.children[0] || built);
    if (i % 4 === 3) await report(0.5 + 0.15 * (i / footprints.length), 'Raising the city');
  }
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(14, 14, 0.35, 40),
    new THREE.MeshStandardMaterial({ map: paver, color: 0xcfd6dc, roughness: 0.85 })
  );
  plaza.position.y = sampleHeight(0, 0) + 0.15;
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  const plazaKit = buildPlazaKit(13);
  if (plazaKit) {
    const plazaY = sampleHeight(0, 0) + 0.2;
    const collapsedPlaza = collapseToMaterials(plazaKit);
    collapsedPlaza.position.y = plazaY;
    cityGroup.add(collapsedPlaza);
    const colR = 13 - 2.2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      collision.addCylinder(Math.cos(a) * colR, Math.sin(a) * colR, 0.55, 5.2, plazaY, null);
    }
  }
  root.add(cityGroup);

  // Industrial yards + dock from three-live Industrial / Architecture kits
  const industrialSpots = [
    [-48, 36, 1.1],
    [150, -45, 1.0],
    [-165, 55, 0.95]
  ];
  for (const [ix, iz, sc] of industrialSpots) {
    const yard = buildIndustrialYard({ scale: sc });
    if (!yard) break;
    const collapsed = collapseToMaterials(yard);
    const baseY = sampleHeight(ix, iz);
    collapsed.position.set(ix, baseY, iz);
    root.add(collapsed);
    collision.addBox(ix, iz, 14 * sc, 12 * sc, 5 * sc, baseY, collapsed.children[0] || null);
  }
  const dock = buildDockKit();
  if (dock) {
    dock.position.set(-32, sampleHeight(-32, 42) + 0.05, 48);
    root.add(dock);
  }
  if (kitsReady) {
    console.info('[realm] google/three-live Architecture + Industrial kits active');
  }

  // Forests — two instanced meshes instead of a mesh per trunk and puff
  await report(0.72, 'Planting trees');
  let seed = 99;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const treeSpots = [];
  for (let i = 0; i < 380; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).forest < 0.22) continue;
    // Keep the plaza and the first lesson clear
    if (Math.hypot(x, z + 4) < 28) continue;
    treeSpots.push({
      x, z,
      y: sampleHeight(x, z),
      s: 0.65 + rng() * 1.05,
      rot: rng() * Math.PI * 2,
      leaf: 0.28 + rng() * 0.08
    });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.2, 0.32, 2.6, 6);
  const leafGeo = new THREE.SphereGeometry(1.15, 7, 5);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeSpots.length));
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, treeSpots.length));
  trunkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, treeSpots.length) * 3), 3);
  leafMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, treeSpots.length) * 3), 3);
  trunkMesh.castShadow = false;
  trunkMesh.receiveShadow = true;
  leafMesh.castShadow = false;
  leafMesh.receiveShadow = true;
  const dummyM = new THREE.Matrix4();
  const dummyC = new THREE.Color();
  const trunkBases = [];
  const leafBases = [];
  const treeHidden = [];
  treeSpots.forEach((t, i) => {
    dummyM.makeRotationY(t.rot);
    dummyM.scale(new THREE.Vector3(t.s, t.s, t.s));
    dummyM.setPosition(t.x, t.y + 1.3 * t.s, t.z);
    trunkMesh.setMatrixAt(i, dummyM);
    trunkBases.push(dummyM.clone());
    dummyC.setHex(0x5c4033);
    trunkMesh.setColorAt(i, dummyC);
    dummyM.makeRotationY(t.rot);
    dummyM.scale(new THREE.Vector3(t.s * 1.15, t.s * 0.85, t.s * 1.1));
    dummyM.setPosition(t.x, t.y + 2.7 * t.s, t.z);
    leafMesh.setMatrixAt(i, dummyM);
    leafBases.push(dummyM.clone());
    treeHidden.push(0);
    dummyC.setHSL(t.leaf, 0.45, 0.28);
    leafMesh.setColorAt(i, dummyC);
    collision.addCylinder(t.x, t.z, 0.55 * t.s, 2.4 * t.s, t.y, null);
  });
  trunkMesh.count = treeSpots.length;
  leafMesh.count = treeSpots.length;
  if (treeSpots.length) root.add(trunkMesh, leafMesh);

  // Mountain rocks, one instanced mesh
  const rockSpots = [];
  for (let i = 0; i < 140; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).mountain < 0.28) continue;
    rockSpots.push({
      x, z,
      y: sampleHeight(x, z),
      s: 1.4 + rng() * 3.2,
      rx: rng() * 3,
      ry: rng() * 3,
      rz: rng() * 3
    });
  }
  const rockMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(1, 0),
    new THREE.MeshStandardMaterial({ map: rock, color: 0x8b939e, roughness: 0.92, flatShading: true }),
    Math.max(1, rockSpots.length)
  );
  rockMesh.castShadow = true;
  rockMesh.receiveShadow = true;
  rockSpots.forEach((r, i) => {
    dummyM.makeRotationFromEuler(new THREE.Euler(r.rx, r.ry, r.rz));
    dummyM.scale(new THREE.Vector3(r.s, r.s * 0.85, r.s));
    dummyM.setPosition(r.x, r.y + r.s * 0.4, r.z);
    rockMesh.setMatrixAt(i, dummyM);
  });
  rockMesh.count = rockSpots.length;
  if (rockSpots.length) root.add(rockMesh);

  // Markers / relics from config — tall beacons so mission goals are easy to spot
  const markers = {};
  function addMarker(id, x, z, color, label, extra = {}) {
    const group = new THREE.Group();
    group.position.set(x, sampleHeight(x, z), z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.2, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    group.add(ring);
    const isGuide = id === 'guide';
    const tall = extra.bossId || extra.kind === 'boss' || String(id).startsWith('boss_') || isGuide;
    const beamH = tall ? 22 : 7;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(tall ? 0.45 : 0.28, tall ? 0.7 : 0.45, beamH, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isGuide ? 0.9 : (tall ? 0.5 : 0.38), depthWrite: false })
    );
    beam.position.y = beamH / 2;
    group.add(beam);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(tall ? 1.35 : 1.05, 20, 16),
      new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: tall ? 1.6 : 1.15, roughness: 0.35, metalness: 0.2
      })
    );
    orb.position.y = beamH + 0.4;
    group.add(orb);
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.4, 4),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    tip.position.y = beamH + 1.6;
    tip.rotation.x = Math.PI;
    group.add(tip);
    group.userData = { id, label, x, z, ...extra, beam, orb, ring, tip, beamH };
    if (isGuide) addGuidePerson(group);
    group.traverse((obj) => { obj.frustumCulled = false; });
    root.add(group);
    markers[id] = group;
    return group;
  }

  const markerDefs = worldConfig?.markers?.length ? worldConfig.markers : [
    { id: 'guide', x: 0, z: 38, color: '#38bdf8', label: 'Realm Guide' },
    { id: 'lake_dock', x: -32, z: 42, color: '#2dd4bf', label: 'Lake Dock' },
    { id: 'mountain_shrine', x: 18, z: 92, color: '#fbbf24', label: 'Mountain Shrine' },
    { id: 'boss_city', x: 14, z: 34, color: '#f472b6', label: 'Street Phantom', bossId: 'city_echo' },
    { id: 'boss_forest', x: 72, z: 28, color: '#4ade80', label: 'Verdant Fist', bossId: 'forest_echo' },
    { id: 'boss_peak', x: 22, z: 100, color: '#f97316', label: 'Peak Sovereign', bossId: 'peak_echo' }
  ];
  for (const m of markerDefs) {
    addMarker(m.id, m.x, m.z, parseInt(String(m.color).replace('#', ''), 16) || 0x38bdf8, m.label || m.id, {
      bossId: m.bossId || null,
      kind: m.kind || null
    });
  }

  const relics = [];
  const relicSpots = worldConfig?.relics?.length
    ? worldConfig.relics.map((r) => [r.x, r.z, r.id])
    : [[58, 22, 'relic_0'], [68, 8, 'relic_1'], [78, 34, 'relic_2'], [64, 40, 'relic_3'], [82, 16, 'relic_4']];
  for (const [x, z, relicId] of relicSpots) {
    const relic = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.6, 0),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.45
      })
    );
    relic.position.set(x, sampleHeight(x, z) + 1.3, z);
    relic.userData = { relicId, taken: false };
    root.add(relic);
    relics.push(relic);
  }

  // Clouds — one instanced mesh so they stay cheap while the group drifts
  const clouds = new THREE.Group();
  const cloudCount = 48;
  const cloudMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(10, 7, 5),
    new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.38, depthWrite: false }),
    cloudCount
  );
  for (let i = 0; i < cloudCount; i++) {
    const sx = 1.6 + rng();
    const sy = 0.35 + rng() * 0.25;
    const sz = 1.1 + rng() * 0.6;
    dummyM.makeScale(sx, sy, sz);
    dummyM.setPosition(-HALF + rng() * WORLD_SIZE, 52 + rng() * 48, -HALF + rng() * WORLD_SIZE);
    cloudMesh.setMatrixAt(i, dummyM);
  }
  clouds.add(cloudMesh);
  root.add(clouds);

  // Distant mini-globe (shows planet metaphor)
  const globe = new THREE.Mesh(
    new THREE.SphereGeometry(18, 32, 24),
    new THREE.MeshStandardMaterial({
      color: 0x2a6f8f,
      emissive: 0x0b3a4a,
      emissiveIntensity: 0.2,
      roughness: 0.55,
      metalness: 0.2
    })
  );
  // Continents on globe via vertex colors roughly
  globe.position.set(0, 90, -HALF - 40);
  root.add(globe);
  const atmos = new THREE.Mesh(
    new THREE.SphereGeometry(19.5, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x7ec8e3, transparent: true, opacity: 0.18, side: THREE.BackSide })
  );
  globe.add(atmos);

  function groundY(x, z) {
    const fx = THREE.MathUtils.clamp(((x + HALF) / WORLD_SIZE) * SEG, 0, SEG);
    const fz = THREE.MathUtils.clamp(((z + HALF) / WORLD_SIZE) * SEG, 0, SEG);
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(SEG, x0 + 1);
    const z1 = Math.min(SEG, z0 + 1);
    const tx = fx - x0;
    const tz = fz - z0;
    const h00 = heightGrid[z0 * gridN + x0];
    const h10 = heightGrid[z0 * gridN + x1];
    const h01 = heightGrid[z1 * gridN + x0];
    const h11 = heightGrid[z1 * gridN + x1];
    let y = h00 * (1 - tx) * (1 - tz) + h10 * tx * (1 - tz) + h01 * (1 - tx) * tz + h11 * tx * tz;
    if (!Number.isFinite(y)) y = sampleHeight(x, z);
    for (const lake of lakeSurfaces) {
      if (Math.hypot(x - lake.x, z - lake.z) < lake.r) y = Math.max(y, lake.surface);
    }
    if (y < -0.85) y = -1.02;
    // The starting platform sits above the terrain grid. Plant feet on its top face.
    const {radiusTop, height} = plaza.geometry.parameters;
    if (Math.hypot(x,z) <= radiusTop) return Math.max(y + 0.06, plaza.position.y + height / 2);
    return y + 0.06;
  }

  const lessonRingPos = { x: 0, z: 7 };
  const tutorialRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.16, 8, 28),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );
  tutorialRing.rotation.x = Math.PI / 2;
  tutorialRing.position.set(lessonRingPos.x, groundY(lessonRingPos.x, lessonRingPos.z) + 0.4, lessonRingPos.z);
  const ringPost = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, 3.2, 6),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 })
  );
  ringPost.position.set(lessonRingPos.x, groundY(lessonRingPos.x, lessonRingPos.z) + 1.6, lessonRingPos.z);
  root.add(tutorialRing, ringPost);

  const gate = new THREE.Group();
  gate.name = 'splat-gate';
  gate.userData = { id: 'splat-gate', label: 'Enter the Forest Gate', kind: 'splat' };
  const gateX = 48;
  const gateZ = 26;
  const gateY = groundY(gateX, gateZ);
  gate.position.set(gateX, gateY, gateZ);
  const gateBeamH = 22;
  const gateBeam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.9, gateBeamH, 12),
    new THREE.MeshBasicMaterial({ color: 0x4ade80, transparent: true, opacity: 0.55, depthWrite: false })
  );
  gateBeam.position.y = gateBeamH / 2;
  const gateOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.15, 18, 14),
    new THREE.MeshStandardMaterial({ color: 0x86efac, emissive: 0x4ade80, emissiveIntensity: 1.4, roughness: 0.35 })
  );
  gateOrb.position.y = gateBeamH + 0.2;
  const gateRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.6, 0.1, 10, 28),
    new THREE.MeshBasicMaterial({ color: 0xbbf7d0 })
  );
  gateRing.rotation.x = Math.PI / 2;
  gateRing.position.y = 0.15;
  gate.userData.beam = gateBeam;
  gate.add(gateBeam, gateOrb, gateRing);
  gate.traverse((obj) => { obj.frustumCulled = false; });
  root.add(gate);
  markers['splat-gate'] = gate;

  const trainingDummy = buildTrainingDummy();
  trainingDummy.position.set(4.6, groundY(4.6, 8.5), 8.5);
  trainingDummy.visible = false;
  root.add(trainingDummy);

  await report(0.92, 'Placing markers');

  const api = {
    size: WORLD_SIZE,
    half: HALF,
    chunkSize,
    config: worldConfig,
    meta: PLANET_META,
    root,
    markers,
    relics,
    collision,
    tutorialRing, ringPost,
    trainingDummy,
    lessonRing: lessonRingPos,
    sampleHeight,
    sampleBiomes,
    dominantBiome,
    groundY,
    playRadius: PLAY_RADIUS,
    relaxTrees(cam, player) {
      if (!treeSpots.length || !cam || !player) return;
      const abx = player.x - cam.x;
      const abz = player.z - cam.z;
      const ab2 = abx * abx + abz * abz || 1;
      let dirty = false;
      const hide = new THREE.Matrix4();
      for (let i = 0; i < treeSpots.length; i++) {
        const t = treeSpots[i];
        const apx = t.x - cam.x;
        const apz = t.z - cam.z;
        const u = Math.max(0, Math.min(1, (apx * abx + apz * abz) / ab2));
        const near = Math.hypot(t.x - (cam.x + abx * u), t.z - (cam.z + abz * u)) < 1.8
          && u > 0.08 && u < 0.96;
        if (near && !treeHidden[i]) {
          hide.makeScale(0.02, 0.02, 0.02);
          hide.setPosition(t.x, t.y, t.z);
          trunkMesh.setMatrixAt(i, hide);
          leafMesh.setMatrixAt(i, hide);
          treeHidden[i] = 1;
          dirty = true;
        } else if (!near && treeHidden[i]) {
          trunkMesh.setMatrixAt(i, trunkBases[i]);
          leafMesh.setMatrixAt(i, leafBases[i]);
          treeHidden[i] = 0;
          dirty = true;
        }
      }
      if (dirty) {
        trunkMesh.instanceMatrix.needsUpdate = true;
        leafMesh.instanceMatrix.needsUpdate = true;
      }
    },
    clampToWorld(x, z) {
      const limit = Math.min(HALF - 6, PLAY_RADIUS);
      const d = Math.hypot(x, z);
      if (d <= limit || d < 1e-6) return { x, z };
      const s = limit / d;
      return { x: x * s, z: z * s };
    },
    update(t, focus) {
      if (focus) updateShadow(focus.x, focus.y || 0, focus.z);
      collision.restoreFades();
      tutorialRing.rotation.z = t * 1.2;
      if (trainingDummy.userData.hp > 0 && trainingDummy.visible) {
        trainingDummy.rotation.x = 0;
        trainingDummy.rotation.z = 0;
        trainingDummy.rotation.y = Math.sin(t * 1.4) * 0.08;
      }
      ocean.material.opacity = 0.86 + Math.sin(t * 0.55) * 0.035;
      if (ocean.material.map) {
        ocean.material.map.offset.x = (t * 0.008) % 1;
        ocean.material.map.offset.y = (t * 0.005) % 1;
      }
      clouds.rotation.y = t * 0.006;
      sky.rotation.y = t * 0.002;
      globe.rotation.y = t * 0.05;
      for (const relic of relics) {
        if (relic.userData.taken) continue;
        relic.rotation.y = t * 1.5;
        relic.position.y = sampleHeight(relic.position.x, relic.position.z) + 1.3 + Math.sin(t * 2 + relic.position.x) * 0.2;
      }
      for (const m of Object.values(markers)) {
        const orb = m.userData.orb || m.children[2];
        const tip = m.userData.tip || m.children[3];
        const ring = m.userData.ring || m.children[0];
        const pulse = 0.5 + Math.sin(t * 2.4 + m.position.x) * 0.5;
        const beamH = m.userData.beamH || 7;
        if (orb) orb.position.y = beamH + 0.4 + Math.sin(t * 2.1 + m.position.x) * 0.28;
        if (tip) tip.position.y = beamH + 1.6 + Math.sin(t * 2.1 + m.position.x) * 0.28;
        if (ring) {
          ring.scale.setScalar(1 + pulse * 0.15);
          ring.material.opacity = 0.35 + pulse * 0.35;
        }
        const active = !!m.userData.activeTarget;
        m.scale.setScalar(active ? 1.35 + pulse * 0.12 : 1);
        if (m.userData.beam) {
          m.userData.beam.material.opacity = active ? 0.72 : 0.32;
          m.userData.beam.scale.set(active ? 1.35 : 1, active ? 1.15 : 1, active ? 1.35 : 1);
        }
        if (orb?.material?.emissiveIntensity != null) {
          orb.material.emissiveIntensity = active ? 1.8 + pulse * 0.6 : 1.15;
        }
        if (ring) ring.material.opacity = active ? 0.55 + pulse * 0.4 : 0.35 + pulse * 0.35;
      }
    },
    dispose() {
      scene.remove(root);
      root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material.dispose?.();
        }
      });
    }
  };
  return api;
}

// Back-compat alias used by adventure bootstrap
export { createRealmWorld as createPlanetWorld };
