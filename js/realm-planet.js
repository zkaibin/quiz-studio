// Mini Terra — ~1/100 Earth-scale playable planet surface (continents, oceans, biomes).
// Flat tangent map: 1 world unit ≈ 0.5 km → ~400 km span ≈ Earth circumference / 100.
import * as THREE from './vendor/three/three.module.min.js';
import {
  grassTexture, waterTexture, asphaltTexture, paverTexture, canvasTexture, lcg, makeFacadeMaps
} from './city-gfx.js';
import {
  getThreeLiveKits,
  buildKitBuilding,
  buildPlazaKit,
  buildIndustrialYard,
  buildDockKit
} from './realm-three-live.js';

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

function makeTree(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.28, 2.6, 7),
    new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.94, flatShading: true })
  );
  trunk.position.y = 1.3;
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.28 + rng() * 0.07, 0.55, 0.26 + rng() * 0.12),
    roughness: 0.9
  });
  for (let i = 0; i < 4; i++) {
    const canopy = new THREE.Mesh(new THREE.SphereGeometry(1.25 - i * 0.16, 9, 7), leaf);
    canopy.position.set((rng() - 0.5) * 0.35, 2.4 + i * 0.7, (rng() - 0.5) * 0.35);
    canopy.scale.set(1.15 + rng() * 0.15, 0.7 + rng() * 0.15, 1.1 + rng() * 0.15);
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

  // Sky dome + atmospheric fog
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(HALF * 1.6, 48, 24),
    new THREE.MeshBasicMaterial({ map: skyTexture(), side: THREE.BackSide, depthWrite: false })
  );
  sky.position.y = 40;
  root.add(sky);
  scene.background = new THREE.Color(0x87b8d8);
  scene.fog = new THREE.FogExp2(0xa8c9dc, 0.00105);

  const hemi = new THREE.HemisphereLight(0xc9e4ff, 0x4a5d3a, 0.85);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff0d6, 1.55);
  sun.position.set(-140, 200, 80);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00015;
  sun.shadow.normalBias = 0.035;
  const span = WORLD_SIZE * 0.4;
  sun.shadow.camera.left = -span;
  sun.shadow.camera.right = span;
  sun.shadow.camera.top = span;
  sun.shadow.camera.bottom = -span;
  sun.shadow.camera.far = WORLD_SIZE;
  root.add(sun);
  root.add(new THREE.AmbientLight(0xe8f0ff, 0.22));
  const rim = new THREE.DirectionalLight(0xa5d8ff, 0.35);
  rim.position.set(100, 40, -120);
  root.add(rim);

  // Textured terrain with biome-aware tinting
  const grass = grassTexture();
  grass.wrapS = grass.wrapT = THREE.RepeatWrapping;
  grass.repeat.set(WORLD_SIZE / 16, WORLD_SIZE / 16);
  grass.anisotropy = 8;
  const rock = rockTexture();
  rock.wrapS = rock.wrapT = THREE.RepeatWrapping;
  rock.repeat.set(WORLD_SIZE / 28, WORLD_SIZE / 28);
  const sand = sandTexture();
  sand.wrapS = sand.wrapT = THREE.RepeatWrapping;
  sand.repeat.set(WORLD_SIZE / 22, WORLD_SIZE / 22);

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
    uvs.setXY(i, (x + HALF) / 16, (z + HALF) / 16);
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
  for (const [lx, lz, r] of [[-32, 42, 26], [120, -60, 22], [-150, -20, 18]]) {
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
  const facadeKinds = ['glass', 'hdb', 'concrete', 'shophouse'];
  footprints.forEach((fp, i) => {
    const [bx, bz, w, d, h] = fp;
    let facadeMap = asphalt;
    try {
      const maps = makeFacadeMaps(facadeKinds[i % facadeKinds.length]);
      facadeMap = maps.map;
    } catch { /* canvas may be unavailable in some test envs */ }
    const bld = makeBuilding(w, d, h, { map: facadeMap }, {
      facade: facadePalette[i % facadePalette.length],
      roofColor: roofPalette[i % roofPalette.length]
    });
    // Tint kit building wall materials toward facade map when present
    if (bld.isGroup && facadeMap) {
      bld.traverse((obj) => {
        if (obj.isMesh && obj.material && !obj.material.map && obj.name !== '') {
          // keep kit PBR colors; slight roughness variety
          obj.material.roughness = Math.min(0.92, (obj.material.roughness || 0.7) + 0.05);
        }
      });
    }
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
    [-48, 36, 1.1],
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
    dock.position.set(-32, sampleHeight(-32, 42) + 0.05, 48);
    root.add(dock);
  }
  if (kitsReady) {
    console.info('[realm] google/three-live Architecture + Industrial kits active');
  }

  // Forests (denser)
  const trees = new THREE.Group();
  let seed = 99;
  const rng = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  for (let i = 0; i < 380; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).forest < 0.22) continue;
    const tree = makeTree(rng);
    tree.scale.setScalar(0.65 + rng() * 1.05);
    tree.position.set(x, sampleHeight(x, z), z);
    tree.rotation.y = rng() * Math.PI * 2;
    trees.add(tree);
  }
  root.add(trees);

  // Mountain rocks
  const rocks = new THREE.Group();
  const boulderMat = new THREE.MeshStandardMaterial({
    map: rock, color: 0x8b939e, roughness: 0.92, flatShading: true
  });
  for (let i = 0; i < 140; i++) {
    const x = -HALF + rng() * WORLD_SIZE;
    const z = -HALF + rng() * WORLD_SIZE;
    if (sampleBiomes(x, z).mountain < 0.28) continue;
    const rockMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(1.4 + rng() * 3.6, 0), boulderMat);
    rockMesh.position.set(x, sampleHeight(x, z) + 0.8, z);
    rockMesh.rotation.set(rng(), rng(), rng());
    rockMesh.castShadow = true;
    rocks.add(rockMesh);
  }
  root.add(rocks);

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
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.85, 14, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.38, depthWrite: false })
    );
    beam.position.y = 7;
    group.add(beam);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(1.05, 20, 16),
      new THREE.MeshStandardMaterial({
        color, emissive: color, emissiveIntensity: 1.15, roughness: 0.35, metalness: 0.2
      })
    );
    orb.position.y = 14.2;
    group.add(orb);
    // Chevron pointer above orb
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.7, 1.4, 4),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 })
    );
    tip.position.y = 16.2;
    tip.rotation.x = Math.PI;
    group.add(tip);
    group.userData = { id, label, x, z, ...extra, beam, orb, ring, tip };
    root.add(group);
    markers[id] = group;
    return group;
  }

  const markerDefs = worldConfig?.markers?.length ? worldConfig.markers : [
    { id: 'guide', x: 2, z: 4, color: '#38bdf8', label: 'Realm Guide' },
    { id: 'lake_dock', x: -32, z: 42, color: '#2dd4bf', label: 'Lake Dock' },
    { id: 'mountain_shrine', x: 18, z: 92, color: '#fbbf24', label: 'Mountain Shrine' },
    { id: 'boss_city', x: 20, z: 14, color: '#f472b6', label: 'Street Phantom', bossId: 'city_echo' },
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

  // Clouds (layered soft volumes)
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0xf8fafc, transparent: true, opacity: 0.38, depthWrite: false
  });
  for (let i = 0; i < 48; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(9 + rng() * 14, 10, 8), cloudMat);
    c.position.set(-HALF + rng() * WORLD_SIZE, 52 + rng() * 48, -HALF + rng() * WORLD_SIZE);
    c.scale.set(2.0 + rng(), 0.4 + rng() * 0.3, 1.3 + rng() * 0.7);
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
        if (orb) orb.position.y = 14.2 + Math.sin(t * 2.1 + m.position.x) * 0.45;
        if (tip) tip.position.y = 16.2 + Math.sin(t * 2.1 + m.position.x) * 0.45;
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
