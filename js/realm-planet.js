// Mini Terra — ~1/100 Earth-scale playable planet surface (continents, oceans, biomes).
// Flat tangent map: 1 world unit ≈ 0.5 km → ~400 km span ≈ Earth circumference / 100.
import * as THREE from './vendor/three/three.module.min.js';
import { grassTexture, waterTexture, asphaltTexture, paverTexture } from './city-gfx.js';
import {
  getThreeLiveKits,
  buildKitBuilding,
  buildPlazaKit,
  buildIndustrialYard,
  buildDockKit
} from './realm-three-live.js';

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
  // Explicit mountain belt north of capital + ridge noise
  const rangeBand = smoothstep(120, 160, z) * (1 - smoothstep(250, 300, z)) * (1 - smoothstep(90, 140, Math.abs(x)));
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
  // Authored lake basins (dock landmark)
  const lakeBasin = Math.exp(-(((x + 40) / 32) ** 2) - (((z - 50) / 28) ** 2));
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

function makeTree(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.26, 2.4, 6),
    new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.92 })
  );
  trunk.position.y = 1.2;
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.27 + rng() * 0.08, 0.5, 0.28 + rng() * 0.1),
    roughness: 0.88
  });
  for (let i = 0; i < 3; i++) {
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.15 - i * 0.18, 8, 6), leaf);
    canopy.position.y = 2.5 + i * 0.75;
    canopy.scale.set(1.1, 0.75, 1.1);
    canopy.castShadow = true;
    g.add(canopy);
  }
  return g;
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
export function createRealmWorld({ scene, worldConfig = null }) {
  const WORLD_SIZE = worldConfig?.size || PLANET_META.size;
  const HALF = WORLD_SIZE / 2;
  const SEG = worldConfig?.segment || 192;
  const chunkSize = worldConfig?.chunkSize || 96;

  const root = new THREE.Group();
  root.name = 'miniTerra';
  scene.add(root);

  // Atmosphere-like background
  scene.background = new THREE.Color(0x7ec8e3);
  scene.fog = new THREE.FogExp2(0x9ec9e0, 0.00135);

  const hemi = new THREE.HemisphereLight(0xb1d7ff, 0x3d4f2f, 0.75);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff1d0, 1.35);
  sun.position.set(-120, 180, 60);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const span = WORLD_SIZE * 0.45;
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  sun.shadow.camera.far = WORLD_SIZE;
  root.add(sun);
  root.add(new THREE.AmbientLight(0xffffff, 0.18));

  // Textured terrain
  const grass = grassTexture();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(WORLD_SIZE / 18, WORLD_SIZE / 18);
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const uvs = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = sampleHeight(x, z);
    pos.setY(i, h);
    const col = terrainColor(x, z, h);
    colors[i * 3] = col.r; colors[i * 3 + 1] = col.g; colors[i * 3 + 2] = col.b;
    uvs.setXY(i, (x + HALF) / 18, (z + HALF) / 18);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({
      map: grass,
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.02
    })
  );
  terrain.receiveShadow = true;
  root.add(terrain);

  // Global ocean disc under continents
  const oceanTex = waterTexture();
  oceanTex.wrapS = oceanTex.wrapT = THREE.RepeatWrapping;
  oceanTex.repeat.set(40, 40);
  const ocean = new THREE.Mesh(
    new THREE.CircleGeometry(HALF * 1.15, 96),
    new THREE.MeshStandardMaterial({
      map: oceanTex,
      color: 0x1a5f7a,
      transparent: true,
      opacity: 0.88,
      roughness: 0.18,
      metalness: 0.45,
      depthWrite: false
    })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -1.2;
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
  for (const [lx, lz, r] of [[-40, 50, 28], [120, -60, 22], [-150, -20, 18]]) {
    const lake = new THREE.Mesh(new THREE.CircleGeometry(r, 40), lakeMat.clone());
    lake.rotation.x = -Math.PI / 2;
    lake.position.set(lx, sampleHeight(lx, lz) - 0.2, lz);
    root.add(lake);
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
  const asphalt = asphaltTexture();
  asphalt.wrapS = asphalt.wrapT = THREE.RepeatWrapping;
  asphalt.repeat.set(4, 4);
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
  footprints.forEach((fp, i) => {
    const [bx, bz, w, d, h] = fp;
    const bld = makeBuilding(w, d, h, { map: asphalt }, {
      facade: facadePalette[i % facadePalette.length],
      roofColor: roofPalette[i % roofPalette.length]
    });
    bld.position.set(bx, sampleHeight(bx, bz), bz);
    cityGroup.add(bld);
  });
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(14, 14, 0.35, 40),
    new THREE.MeshStandardMaterial({ map: paver, color: 0xcfd6dc, roughness: 0.85 })
  );
  plaza.position.y = sampleHeight(0, 0) + 0.15;
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  const plazaKit = buildPlazaKit(13);
  if (plazaKit) {
    plazaKit.position.y = sampleHeight(0, 0) + 0.2;
    cityGroup.add(plazaKit);
  }
  root.add(cityGroup);

  // Industrial yards + dock from three-live Industrial / Architecture kits
  const industrialSpots = [
    [-55, 40, 1.15],
    [150, -45, 1.0],
    [-165, 55, 0.95]
  ];
  for (const [ix, iz, sc] of industrialSpots) {
    const yard = buildIndustrialYard({ scale: sc });
    if (!yard) break;
    yard.position.set(ix, sampleHeight(ix, iz), iz);
    root.add(yard);
  }
  const dock = buildDockKit();
  if (dock) {
    dock.position.set(-40, sampleHeight(-40, 50) + 0.05, 58);
    root.add(dock);
  }
  if (kitsReady) {
    console.info('[realm] google/three-live Architecture + Industrial kits active');
  }

  // Forests
  const trees = new THREE.Group();
  let seed = 99;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 220; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).forest < 0.28) continue;
    const tree = makeTree(rng);
    tree.scale.setScalar(0.7 + rng() * 0.9);
    tree.position.set(x, sampleHeight(x, z), z);
    tree.rotation.y = rng() * Math.PI * 2;
    trees.add(tree);
  }
  root.add(trees);

  // Mountain rocks
  const rocks = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95, flatShading: true });
  for (let i = 0; i < 90; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).mountain < 0.3) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + rng() * 3.2, 0), rockMat);
    rock.position.set(x, sampleHeight(x, z) + 0.8, z);
    rock.rotation.set(rng(), rng(), rng());
    rock.castShadow = true;
    rocks.add(rock);
  }
  root.add(rocks);

  // Markers / relics from config
  const markers = {};
  function addMarker(id, x, z, color, label, extra = {}) {
    const group = new THREE.Group();
    group.position.set(x, sampleHeight(x, z), z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.4, 0.4, 5.2, 12),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false })
    );
    beam.position.y = 2.8;
    group.add(beam);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.6, 16, 12),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.85 })
    );
    orb.position.y = 5.2;
    group.add(orb);
    group.userData = { id, label, x, z, ...extra };
    root.add(group);
    markers[id] = group;
    return group;
  }

  const markerDefs = worldConfig?.markers?.length ? worldConfig.markers : [
    { id: 'guide', x: 2, z: 4, color: '#38bdf8', label: 'Realm Guide' },
    { id: 'lake_dock', x: -40, z: 50, color: '#2dd4bf', label: 'Lake Dock' },
    { id: 'mountain_shrine', x: 30, z: 210, color: '#fbbf24', label: 'Mountain Shrine' },
    { id: 'boss_city', x: 24, z: 12, color: '#f472b6', label: 'Street Phantom', bossId: 'city_echo' },
    { id: 'boss_forest', x: 120, z: 30, color: '#4ade80', label: 'Verdant Fist', bossId: 'forest_echo' },
    { id: 'boss_peak', x: 25, z: 220, color: '#f97316', label: 'Peak Sovereign', bossId: 'peak_echo' }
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
    : [[90, 20, 'relic_0'], [110, -10, 'relic_1'], [135, 40, 'relic_2'], [100, 55, 'relic_3'], [125, 5, 'relic_4']];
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

  // Clouds (soft spheres — readable from any camera angle)
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.42, depthWrite: false
  });
  for (let i = 0; i < 36; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(8 + rng() * 12, 10, 8), cloudMat);
    c.position.set(-HALF + rng() * WORLD_SIZE, 48 + rng() * 40, -HALF + rng() * WORLD_SIZE);
    c.scale.set(1.8 + rng(), 0.45 + rng() * 0.25, 1.2 + rng() * 0.6);
    clouds.add(c);
  }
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

  const api = {
    size: WORLD_SIZE,
    half: HALF,
    chunkSize,
    config: worldConfig,
    meta: PLANET_META,
    root,
    markers,
    relics,
    sampleHeight,
    sampleBiomes,
    dominantBiome,
    clampToWorld(x, z) {
      return {
        x: clamp(x, -HALF + 6, HALF - 6),
        z: clamp(z, -HALF + 6, HALF - 6)
      };
    },
    update(t) {
      ocean.material.opacity = 0.84 + Math.sin(t * 0.6) * 0.03;
      clouds.rotation.y = t * 0.008;
      globe.rotation.y = t * 0.05;
      for (const relic of relics) {
        if (relic.userData.taken) continue;
        relic.rotation.y = t * 1.5;
        relic.position.y = sampleHeight(relic.position.x, relic.position.z) + 1.3 + Math.sin(t * 2 + relic.position.x) * 0.2;
      }
      for (const m of Object.values(markers)) {
        const orb = m.children[1];
        if (orb) orb.position.y = 5.2 + Math.sin(t * 2.1 + m.position.x) * 0.25;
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
