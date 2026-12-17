import {interiors} from './realm-rooms.js?vault93';
import {buildIsle,radius as isleRadius} from './realm-isle.js?vault93';
import {cargo} from './realm-crates.js';
import {wildlife} from './realm-wildlife.js';
import {plantWind} from './realm-wind.js?sky73';
// Mini Terra — ~1/100 Earth-scale playable planet surface (continents, oceans, biomes).
// Flat tangent map: 1 world unit ≈ 0.5 km → ~400 km span ≈ Earth circumference / 100.
import * as THREE from './vendor/three/three.module.min.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';
import {
  grassTexture, waterTexture, paverTexture, canvasTexture, lcg
} from './city-gfx.js';
import {
  getThreeLiveKits,
  buildIndustrialYard,
  buildDockKit
} from './realm-three-live.js';
import {terrainMaterial} from './realm-terrain.js';
import {buildCave,cave} from './realm-cave.js';
import {createTravellers} from './realm-travellers.js?quay95';
import {createWeather} from './realm-weather.js?sky73';
import {pierReflection} from './realm-reflection.js';
import {createSkyCycle} from './realm-sky.js?sky73';
import {buildPier,onPier} from './realm-pier.js?shade66';
import { buildWorkshop } from './realm-workshop.js?shade66';
import { buildDojo, court } from './realm-dojo.js';
import { loadSurfaces, residence, compassRose, gateway, foliage, flowerBeds, avenue } from './realm-capital.js?city65';
import { terrainWindow, lakeMaterial } from './realm-graphics.js?water64';
import { createCollisionWorld } from './realm-collision.js?phase2';

export const REALM_LIGHTING = Object.freeze({
  sun: 3.2,
  hemi: 0.65,
  ambient: 0.15,
  rim: 0.62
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
  const r=isleRadius(x,z);
  if(r<28) {
    const sea=smoothstep(15,20,r);
    return {mountain:0,forest:0,desert:0,lake:0,river:0,city:0,sea,beach:1-sea};
  }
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
  const r=isleRadius(x,z);
  return lerp(.6-4.6*smoothstep(14,21,r),h,smoothstep(28,36,r));
}

export function dominantBiome(x, z) {
  if(isleRadius(x,z)<18) return 'Coral';
  const b = sampleBiomes(x, z);
  let best = 'sea'; let score = -1;
  for (const [k, v] of Object.entries(b)) {
    if (v > score) { score = v; best = k; }
  }
  return best;
}

function terrainColor(x, z, h, b) {
  const c = new THREE.Color(0xb4efae);
  c.lerp(new THREE.Color(0x1b4f72), b.sea);
  c.lerp(new THREE.Color(0xd2b48c), b.beach);
  c.lerp(new THREE.Color(0xc2b280), b.desert);
  c.lerp(new THREE.Color(0x83cfa3), b.forest);
  c.lerp(new THREE.Color(0x94aac1), b.mountain);
  c.lerp(new THREE.Color(0xe7e5e4), b.mountain * clamp((h - 18) / 20, 0, 1));
  c.lerp(new THREE.Color(0xdceacc), b.city * 0.55);
  c.lerp(new THREE.Color(0x3a7d5a), b.lake * 0.2);
  const n = (fbm(x * 0.08, z * 0.08) - 0.5) * 0.07;
  c.offsetHSL(0, 0, n);
  return c;
}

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
  hpBack.name = 'dummyHpBack';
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
  const rooms=interiors(root);
  root.name = 'miniTerra';
  scene.add(root);
  const collision = createCollisionWorld();

  // Sky dome + atmospheric fog
  await report(0.06, 'Loading stone, grass and sky');
  const maps = await loadSurfaces();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(HALF * 1.6, 48, 24),
    new THREE.MeshBasicMaterial({ map: maps.sky || skyTexture(), side: THREE.BackSide, depthWrite: false, fog:false, toneMapped:false })
  );
  sky.renderOrder = 10;
  sky.rotation.y = -1.2;
  root.add(sky);
  scene.background = new THREE.Color(0x87b8d8);
  scene.fog = new THREE.FogExp2(0xbad3e6, 0.012);

  // Key 3.2 against fill 0.65 + 0.15 is 4:1. The cool rim stays.
  const hemi = new THREE.HemisphereLight(0xc9e4ff, 0x4a5d3a, REALM_LIGHTING.hemi);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, REALM_LIGHTING.sun);
  sun.shadow.autoUpdate = false;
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
  let shadowX = Infinity;
  let shadowZ = 0;
  function updateShadow(x, y, z) {
    if (Math.hypot(x - shadowX, z - shadowZ) < 6) return;
    shadowX = x;
    shadowZ = z;
    sun.target.position.set(x, y, z);
    sun.position.set(x - 31, y + 48, z - 23);
    sun.shadow.needsUpdate = true;
    sun.target.updateMatrixWorld();
    sun.shadow.camera.updateProjectionMatrix();
  }
  updateShadow(0, 2, 0);
  root.add(new THREE.AmbientLight(0xe8f0ff, REALM_LIGHTING.ambient));
  const rim = new THREE.DirectionalLight(0xa5d8ff, REALM_LIGHTING.rim);
  rim.position.set(100, 40, -120);
  root.add(rim);

  // Textured terrain with biome-aware tinting
  const grass = maps.meadow || grassTexture();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(1, 1);
  grass.anisotropy = 2;
  const rock = maps.cliff || rockTexture();
  rock.wrapS = rock.wrapT = THREE.RepeatWrapping;
  rock.repeat.set(1, 1);
  const sand = sandTexture();
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
  sand.repeat.set(1, 1);

  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const biome = new Float32Array(pos.count * 2);
  const uvs = geo.attributes.uv;
  const gridN = SEG + 1;
  const heightGrid = new Float32Array(gridN * gridN);
  const caveFloor=sampleHeight(cave.x,cave.z);
  const lakeBed = sampleHeight(-32,42);
  const batch = 4500;
  for (let start = 0; start < pos.count; start += batch) {
    const end = Math.min(pos.count, start + batch);
    for (let i = start; i < end; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // Keep the sloping shore below the deck, including adjacent grid corners.
      const shore = smoothstep(11,17,Math.hypot(x+32,z-58));
      const natural = sampleHeight(x,z);
      const grade=smoothstep(12,17,Math.hypot(x-cave.x,z-cave.z));
      const h = lerp(caveFloor,lerp(Math.min(lakeBed,natural),natural,shore),grade);
      pos.setY(i, h);
      const gx = Math.max(0, Math.min(SEG, Math.round(((x + HALF) / WORLD_SIZE) * SEG)));
      const gz = Math.max(0, Math.min(SEG, Math.round(((z + HALF) / WORLD_SIZE) * SEG)));
      heightGrid[gz * gridN + gx] = h;
      const b = sampleBiomes(x,z);
      biome[2*i] = clamp(b.mountain,0,1);
      biome[2*i+1] = clamp(b.desert+b.beach,0,1);
      const col = terrainColor(x, z, h, b);
      colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
      // One tile per 12 world units.
      uvs.setXY(i, (x + HALF) / 12, (z + HALF) / 12);
    }
    await report(0.08 + 0.32 * (end / pos.count), 'Painting biomes');
  }
  geo.setAttribute('biome', new THREE.BufferAttribute(biome,2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geo,
    terrainMaterial(grass,rock,sand)
  );
  const focusTerrain = terrainWindow(geo, WORLD_SIZE, SEG);
  focusTerrain(0, 0, scene.fog.density);
  terrain.receiveShadow = true;
  root.add(terrain);

  // Global ocean disc under continents
  const oceanTex = waterTexture();
  oceanTex.wrapS = oceanTex.wrapT = THREE.RepeatWrapping;
  oceanTex.repeat.set(48, 48);
  oceanTex.anisotropy = 2;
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
  const lakeMat = lakeMaterial(sky.material.map, oceanTex, sky.rotation.y, heightGrid, WORLD_SIZE);
  const lakeSurfaces = [];
  for (const [lx, lz, r] of [[-32, 42, 26], [120, -60, 22], [-150, -20, 18]]) {
    const surface = sampleHeight(lx, lz) + (lx === -32 ? 0.48 : 0.15);
    const lake = new THREE.Mesh(new THREE.CircleGeometry(r, 56), lakeMat);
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

  // Capital and settlements share surfaces but retain independent culling.
  const paver = maps.stone || paverTexture();
  paver.repeat.set(9,9);
  const cityGroup = new THREE.Group();
  const kitsReady = !!getThreeLiveKits();
  const footprints = worldConfig?.buildings?.length ? worldConfig.buildings : [
    [14, 12, 12, 10, 18], [22, -10, 10, 12, 24], [-18, 16, 11, 11, 16],
    [30, 20, 9, 9, 28], [-10, -18, 14, 10, 12], [8, 28, 8, 10, 20],
    [-26, -8, 10, 9, 14], [36, 4, 9, 11, 18], [18, 40, 8, 8, 22],
    [-35, 25, 10, 10, 15], [140, -25, 12, 10, 20], [155, -35, 9, 9, 26],
    [-155, 35, 11, 10, 17], [-170, 45, 8, 9, 21]
  ];
  const dojoFloor = sampleHeight(0,0) + 0.355;
  let dojoDummy = null, dojoRoom = null;
  for (let i = 0; i < footprints.length; i++) {
    const fp = footprints[i];
    const [bx, bz, w, d, h] = fp;
    if (bx === court.x && bz === court.z && w === court.width && d === court.depth) {
      dojoDummy = buildTrainingDummy();
      dojoRoom = buildDojo(maps, collision, dojoFloor, dojoDummy);
      root.add(dojoRoom, dojoDummy);
      continue;
    }
    const baseY = sampleHeight(bx, bz);
    const built = residence(w, d, h, maps, i);
    built.position.set(bx, baseY, bz);
    cityGroup.add(built);
    collision.addBox(bx, bz, w + 1.2, d + 1.2, h + 1.5, baseY, built.children[0] || built);
    if (i % 4 === 3) await report(0.5 + 0.15 * (i / footprints.length), 'Raising the city');
  }
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(14, 14, 0.35, 40),
    new THREE.MeshLambertMaterial({ map: paver, color: 0xfff7e6 })
  );
  plaza.position.y = sampleHeight(0, 0) + 0.15;
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  const hollow=buildCave(root,caveFloor,collision);
  const pier = buildPier(maps,lakeSurfaces[0].surface+.37,collision);
  root.add(pier.root);
  const dock = buildDockKit();
  const workshop = dojoDummy ? buildWorkshop(collision, groundY(-11,16)) : null;
  if (workshop) cityGroup.add(workshop);
  if (dock) dock.position.set(-32, lakeSurfaces[0].surface, 48);
  const plazaY = plaza.position.y + 0.175;
  const seal = compassRose();
  seal.position.set(0, plazaY + 0.006, 0);
  cityGroup.add(seal, gateway(maps, collision, plazaY));
  const beds=flowerBeds(groundY);
  cityGroup.add(avenue(paver,groundY), beds);
  root.add(cityGroup);

  // Industrial yards + dock from three-live Industrial / Architecture kits
  const industrialSpots = [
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
  if (dock) {
    dock.traverse(obj => {
      if (obj.isMesh && obj.material.color.getHex() === 0x78716c) {
        obj.material.map = maps.roof || null;
        obj.material.color.setHex(0xe5be8a);
      }
    });
    root.add(dock);
  }
  if (kitsReady) {
    console.info('[realm] google/three-live Architecture + Industrial kits active');
  }

  // All trunks and crowns share two instanced draws.
  await report(0.72, 'Planting trees');
  let seed = 99;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const treeSpots = [];
  const plant = (x,z,s,slim) => {
    if (onPier(x,z) || isleRadius(x,z)<30) return;
    if (dojoDummy && court.contains(x,z)) return;
    const y = groundY(x,z);
    if (collision.overlaps(x,z,y,0.95) || lakeSurfaces.some(lake => Math.hypot(x-lake.x,z-lake.z)<lake.r && y<=lake.surface+0.15)) return;
    const tree = {x,z,y,s,slim,rot:rng()*Math.PI,leaf:rng()};
    // Reserve the deck and approaches without changing the rest of the seeded grove.
    if (dock && Math.abs(x-dock.position.x)<11 && Math.abs(z-dock.position.z)<6) return;
    if (workshop && Math.abs(x+8)<4 && Math.abs(z-16)<3) return;
    if (Math.abs(x-cave.x)<9 && Math.abs(z-cave.z)<11) return;
    treeSpots.push(tree);
  };
  for (const side of [-1,1]) {
    plant(side*5.25,7.25,1.15,true);
    for (let j=0;j<5;j++) plant(side*3.75,15+j*4.7,0.82+rng()*0.35,true);
  }
  const reserved = [...(worldConfig?.markers || []), ...(worldConfig?.relics || [])];
  for (let i=0;i<580;i++) {
    const x = (rng()-0.5)*310, z = (rng()-0.5)*310;
    if (Math.hypot(x,z)<20 || (Math.abs(x)<6 && z>0 && z<44)) continue;
    if (reserved.some(p=>Math.hypot(x-p.x,z-p.z)<4)) continue;
    const b = sampleBiomes(x,z);
    if (b.mountain>0.52 || b.sea>0.1 || b.desert>0.38) continue;
    plant(x,z,0.64+rng()*1.14,rng()<0.34);
  }
  const trunkGeo = new THREE.CylinderGeometry(0.12,0.22,2.8,5,1,true);
  const {geometry:leafGeo, material:leafMat} = foliage();
  const trunkMat = new THREE.MeshLambertMaterial({color:0xffffff});
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, Math.max(1, treeSpots.length));
  const leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, Math.max(1, treeSpots.length));
  trunkMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, treeSpots.length) * 3), 3);
  leafMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, treeSpots.length) * 3), 3);
  trunkMesh.castShadow = true;
  trunkMesh.receiveShadow = true;
  leafMesh.castShadow = true;
  leafMesh.receiveShadow = true;
  const dummyM = new THREE.Matrix4();
  const dummyC = new THREE.Color();
  const trunkBases = [];
  const leafBases = [];
  const treeHidden = [];
  treeSpots.forEach((t, i) => {
    dummyM.makeRotationY(t.rot);
    const trunkScale = t.slim ? 0.5 : 0.86;
    dummyM.scale(new THREE.Vector3(t.s * 0.75,t.s * trunkScale,t.s * 0.75));
    dummyM.setPosition(t.x,t.y + 1.18 * trunkScale * t.s,t.z);
    trunkMesh.setMatrixAt(i, dummyM);
    trunkBases.push(dummyM.clone());
    dummyC.setHex(0x5c4033);
    trunkMesh.setColorAt(i, dummyC);
    dummyM.makeRotationY(t.rot);
    const width = (t.slim ? 2.35 : 5.2)*t.s*(.93+.14*t.leaf);
    dummyM.scale(new THREE.Vector3(width,(t.slim ? 5.3 : 4.35)*t.s,width));
    dummyM.setPosition(t.x, t.y + (t.slim ? 3.35 : 3.8)*t.s, t.z);
    leafMesh.setMatrixAt(i, dummyM);
    leafBases.push(dummyM.clone());
    treeHidden.push(0);
    dummyC.setRGB(0.55 + t.leaf*.45,0.7 + t.leaf*.3,0.76 - t.leaf*.24);
    leafMesh.setColorAt(i, dummyC);
    collision.addCylinder(t.x, t.z, 0.55 * t.s, 2.4 * t.s, t.y, null);
  });
  trunkMesh.count = treeSpots.length;
  leafMesh.count = treeSpots.length;
  if (treeSpots.length) root.add(trunkMesh, leafMesh);
  const updateWind=plantWind(root,treeSpots,beds,leafMesh,groundY,lcg(714));

  // Mountain rocks, one instanced mesh
  const rockSpots = [];
  for (let i = 0; i < 140; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).mountain < 0.28) continue;
    rockSpots.push({
      x, z,
      y: sampleHeight(x, z),
      s: 0.7 + rng() * 1.9,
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
    dummyM.setPosition(r.x, r.y - r.s * 0.25, r.z);
    rockMesh.setMatrixAt(i, dummyM);
  });
  rockMesh.count = rockSpots.length;
  if (rockSpots.length) root.add(rockMesh);

  // Markers / relics from config — tall beacons so mission goals are easy to spot
  const markers = {};
  function addMarker(id, x, z, color, label, extra = {}) {
    const group = new THREE.Group();
    group.position.set(x, groundY(x, z), z);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.6, 2.2, 32),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.12;
    group.add(ring);
    const isGuide = id === 'guide';
    const tall = extra.bossId || extra.kind === 'boss' || String(id).startsWith('boss_') || isGuide;
    const beamH = tall ? 12 : 5;
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(tall ? 0.18 : 0.12, tall ? 0.25 : 0.2, beamH, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isGuide ? 0.9 : (tall ? 0.5 : 0.38), depthWrite: false })
    );
    beam.position.y = beamH / 2;
    group.add(beam);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(tall ? 1.1 : 0.8),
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
    if (id==='mountain_shrine') {
      const frame=new THREE.Group();
      const cedar=new THREE.MeshLambertMaterial({color:0xa33724});
      const gold=new THREE.MeshBasicMaterial({color:0xf3b752});
      const bar=(dx,dy,w,h,d,material)=>{
        const part=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),material);
        part.position.set(dx,dy,0);
        frame.add(part);
      };
      for(const side of [-1,1]) {
        bar(side*1.62,1.6,.32,5.5,.42,cedar);
        for(const height of [.38,3.25,4.05]) bar(side*1.62,height,.4,.15,.5,gold);
        collision.addBox(x+side*1.62,z,.32,.42,4.5,group.position.y);
      }
      bar(0,3.7,4.65,.42,.65,cedar);
      bar(0,4.34,5.1,.22,.85,gold);
      bar(0,4.6,5.3,.35,1,new THREE.MeshLambertMaterial({color:0x17434c}));
      group.add(collapseToMaterials(frame));
      const profile=[[.92,-1.86],[.96,-1.72],[.83,-1.63],[.66,-.65],[.56,-.4],[.18,-.25],[.12,0]];
      const bell=new THREE.Mesh(new THREE.LatheGeometry(profile.map(v=>new THREE.Vector2(...v)),24),
        new THREE.MeshStandardMaterial({color:0xd5943f,emissive:0x4c2408,side:THREE.DoubleSide}));
      bell.position.y=3.55;
      group.add(bell);
      group.userData.bell=bell;
      beam.scale.y=.12;
      beam.position.y=4.95;
    }
    if (isGuide) addGuidePerson(group);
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

  function groundY(x, z) {
    if(rooms.active) return rooms.floor;
    if(Math.abs(x)<1.9 && z>=-84 && z<=-73.7) return .66;
    if (onPier(x,z)) return lakeSurfaces[0].surface+.37;
    if (dojoDummy && court.contains(x,z)) return dojoFloor + .014;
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
    if (dock && Math.abs(x + 32) <= 9 && Math.abs(z - 48) <= 4) y = Math.max(y, dock.position.y + 0.3);
    if (y < -0.85) y = -1.02;
    // The starting platform sits above the terrain grid. Plant feet on its top face.
    const {radiusTop, height} = plaza.geometry.parameters;
    if (Math.hypot(x,z) <= radiusTop) return Math.max(y + 0.06, plaza.position.y + height / 2);
    return y + 0.06;
  }

  const lessonRingPos = { x: 0, z: 7 };
  const tutorialRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.15, 0.065, 6, 48),
    new THREE.MeshBasicMaterial({ color: 0xffd64a, toneMapped:false })
  );
  tutorialRing.rotation.x = Math.PI / 2;
  tutorialRing.position.set(lessonRingPos.x, groundY(lessonRingPos.x, lessonRingPos.z) + 0.14, lessonRingPos.z);
  const ringPost = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.41),
    new THREE.MeshLambertMaterial({ color: 0xffc43e, emissive:0xac5403,flatShading:true })
  );
  ringPost.position.set(lessonRingPos.x, groundY(lessonRingPos.x, lessonRingPos.z) + 1.9, lessonRingPos.z);
  root.add(tutorialRing, ringPost);

  // Keep lights and the dojo active. Occlude the outdoor meshes only when
  // the eye is inside and the entire doorway is outside the viewing frustum.
  const outdoors = new THREE.Group();
  outdoors.name = 'Outdoors';
  const doorway = new THREE.Box3(new THREE.Vector3(7.4,dojoFloor,9.5),
                                 new THREE.Vector3(8.4,dojoFloor+3.8,14.5));
  const view = new THREE.Frustum();
  const projection = new THREE.Matrix4();
  if (dojoDummy) {
    for (const obj of [...root.children]) {
      if (obj.isLight || obj === sun.target || obj === dojoDummy || obj === dojoRoom) continue;
      outdoors.add(obj);
    }
    root.add(outdoors);
  }
  const trainingDummy = buildTrainingDummy();
  trainingDummy.position.set(4.6, groundY(4.6, 8.5), 8.5);
  trainingDummy.visible = false;
  root.add(trainingDummy);

  await report(0.92, 'Placing markers');

  // Only stationary scenery casts into the cached shadow map.
  trainingDummy.traverse(obj => { obj.castShadow = false; });
  const contactMap = canvasTexture(64, 64, ctx => {
    const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
    g.addColorStop(0, '#151324ce');
    g.addColorStop(0.42, '#15132488');
    g.addColorStop(1, '#15132400');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }, {repeat:false, anisotropy:1});
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.92),
    new THREE.MeshBasicMaterial({map:contactMap, transparent:true, depthWrite:false}));
  contact.rotation.x = -Math.PI / 2;
  root.add(contact);
  if (dojoDummy) {
    const shadow = contact.clone();
    shadow.material = contact.material.clone();
    shadow.scale.set(1.6,2,1);
    shadow.position.copy(dojoDummy.position);
    shadow.position.y += .008;
    root.add(shadow);
  }
  const mirror=pierReflection(pier.root,dock,lakeSurfaces[0].surface-.05,lakeMat.uniforms);
  const updateWildlife=wildlife(root,groundY,lakeSurfaces[0]);
  const cycle=createSkyCycle({root,scene,sky,sun,hemi,rim,lakeMat});
  const weather=createWeather(root,scene,sky,sun,({x,y,z})=>
    rooms.active || (cave.inside(x,z) && y<caveFloor+5) ||
    (court.contains(x,z) && y<dojoFloor+4.5) ||
    (Math.abs(x+32)<5 && Math.abs(z-60)<3 && y<pier.root.position.y+3.5),dominantBiome);
  const crowd=createTravellers(dojoDummy?outdoors:root,groundY);
  const isle=buildIsle(dojoDummy?outdoors:root,collision,maps,residence);
  const api = {
    isle,rooms,
    cargo:cargo(dojoDummy?outdoors:root,groundY), crowd, hollow, cave,
    weather,
    cycle,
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
    trainingDummy, dojoDummy, workshop, pier,
    dojo: dojoDummy ? court : null,
    updateVisibility(camera,renderer) {
      mirror.update(renderer,camera);
      if (!dojoDummy) return;
      const {x,y,z} = camera.position;
      const visible = outdoors.visible;
      outdoors.visible = true;
      if (court.contains(x,z) && y>dojoFloor && y<dojoFloor+4.5) {
        camera.updateMatrixWorld();
        view.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        outdoors.visible = view.intersectsBox(doorway);
      }
      if (!visible && outdoors.visible) sun.shadow.needsUpdate = true;
    },
    practiceTarget(position) {
      if (trainingDummy.visible) return trainingDummy;
      return dojoDummy && court.contains(position.x,position.z) && position.y < dojoFloor+3 ? dojoDummy : null;
    },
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
      const hide = dummyM;
      for (let i = 0; i < treeSpots.length; i++) {
        const t = treeSpots[i];
        if (!treeHidden[i] && Math.abs(t.x-cam.x)>Math.abs(abx)+2) continue;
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
      if(rooms.active) return {x:THREE.MathUtils.clamp(x,-3.1,3.1),z:THREE.MathUtils.clamp(z,rooms.limit,-94)};
      const limit = Math.min(HALF - 6, PLAY_RADIUS);
      const d = Math.hypot(x, z);
      if (d <= limit || d < 1e-6) return { x, z };
      const s = limit / d;
      return { x: x * s, z: z * s };
    },
    update(t, focus) {
      isle.visible=!focus || isleRadius(focus.x,focus.z)<88;
      if(focus) hollow.update(t,focus,hollow.opened);
      crowd.update(t,focus,cycle.hour);
      pier.update(t,focus);
      if (focus) {
        const floor = groundY(focus.x, focus.z);
        updateShadow(focus.x, floor, focus.z);
        focusTerrain(focus.x, focus.z, scene.fog.density);
        contact.position.set(focus.x, floor + 0.018, focus.z);
        contact.material.opacity = clamp(1 - (focus.y - floor) / 4, 0, 1);
      }
      if (dojoDummy) {
        const data = dojoDummy.userData;
        const elapsed = Math.max(0,t - (data.hitAt ?? -10));
        dojoDummy.rotation.z = -Math.sin(elapsed*18)*Math.exp(-elapsed*5)*.35;
        if (!data.hp && elapsed > 1.5) {
          data.hp = data.maxHp;
          data.hits = 0;
          const fill = dojoDummy.getObjectByName('dummyHpFill');
          fill.scale.x = 1;
          fill.material.color.setHex(0x4ade80);
        }
      }
      ringPost.rotation.y = t * 1.2;
      ringPost.position.y = tutorialRing.position.y + 1.8 + Math.sin(t * 2) * 0.12;
      if (trainingDummy.userData.hp > 0 && trainingDummy.visible) {
        trainingDummy.rotation.x = 0;
        trainingDummy.rotation.z = 0;
        trainingDummy.rotation.y = Math.sin(t * 1.4) * 0.08;
      }
      cycle.update(t,focus);
      updateWildlife(t,focus,cycle.hour);
      weather.update(t,focus);
      updateWind(t,weather.amount);
      lakeMat.uniforms.phase.value = t;
      ocean.material.opacity = 0.86 + Math.sin(t * 0.55) * 0.035;
      if (ocean.material.map) {
        ocean.material.map.offset.x = (t * 0.008) % 1;
        ocean.material.map.offset.y = (t * 0.005) % 1;
      }
      if (focus) sky.position.copy(focus);
      for (const relic of relics) {
        if (relic.userData.taken) continue;
        relic.rotation.y = t * 1.5;
        relic.position.y = sampleHeight(relic.position.x, relic.position.z) + 1.3 + Math.sin(t * 2 + relic.position.x) * 0.2;
      }
      for (const m of Object.values(markers)) {
        if (m.userData.bell && m.userData.rung) {
          const elapsed=t-m.userData.rung;
          m.userData.bell.rotation.z=.45*Math.exp(-elapsed)*Math.sin(10*elapsed);
        }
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
      mirror.dispose();
      scene.remove(root);
      const textures = new Set(Object.values(maps));
      root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material?.map) textures.add(obj.material.map);
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose?.());
          else obj.material.dispose?.();
        }
      });
      textures.forEach(map => map.dispose());
    }
  };
  return api;
}

// Back-compat alias used by adventure bootstrap
export { createRealmWorld as createPlanetWorld };
