// Contiguous Realm Quest world: city, forest, lake/river, mountains, sea.
import * as THREE from './vendor/three/three.module.min.js';

const DEFAULT_WORLD_SIZE = 220;
const DEFAULT_SEG = 128;

function parseColor(v, fallback = 0xffffff) {
  if (typeof v === 'number') return v >>> 0;
  if (typeof v === 'string') {
    const s = v.trim().replace('#', '');
    const n = parseInt(s, 16);
    return Number.isFinite(n) ? (n >>> 0) : fallback;
  }
  return fallback;
}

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
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const xf = x - xi;
  const zf = z - zi;
  const u = xf * xf * (3 - 2 * xf);
  const v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi);
  const b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1);
  const d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, z) {
  let amp = 0.5;
  let freq = 1;
  let sum = 0;
  for (let i = 0; i < 4; i++) {
    sum += amp * noise2(x * freq, z * freq);
    amp *= 0.5;
    freq *= 2.05;
  }
  return sum;
}

/** Biome blend weights for a world XZ point. */
export function sampleBiomes(x, z) {
  const mountain = smoothstep(48, 78, z) * (1 - smoothstep(70, 100, Math.abs(x)));
  const forest = smoothstep(28, 48, x) * (1 - mountain) * (1 - smoothstep(55, 85, z));
  const lake = smoothstep(-20, -48, x) * (1 - smoothstep(40, 70, Math.abs(z)));
  const sea = smoothstep(-55, -85, z);
  const river = Math.exp(-((x + 10) ** 2) / 180) * (1 - sea) * 0.85;
  let city = (1 - mountain) * (1 - forest) * (1 - lake) * (1 - sea);
  city = Math.max(0, city - river * 0.35);
  const sum = mountain + forest + lake + sea + river + city + 1e-5;
  return {
    mountain: mountain / sum,
    forest: forest / sum,
    lake: lake / sum,
    sea: sea / sum,
    river: river / sum,
    city: city / sum
  };
}

export function sampleHeight(x, z) {
  const b = sampleBiomes(x, z);
  const n = fbm(x * 0.035, z * 0.035);
  let h = 0;
  h += b.city * (0.4 + n * 1.2);
  h += b.forest * (1.2 + n * 3.5);
  h += b.mountain * (6 + n * 18 + Math.max(0, z - 50) * 0.22);
  h += b.lake * (-1.6 + n * 0.4);
  h += b.river * (-0.85);
  h += b.sea * (-2.4 + n * 0.3);
  // Plaza flatten
  const plaza = 1 - smoothstep(0, 22, Math.hypot(x, z));
  h = lerp(h, 0.15, plaza * 0.92);
  return h;
}

export function dominantBiome(x, z) {
  const b = sampleBiomes(x, z);
  let best = 'city';
  let score = -1;
  for (const [k, v] of Object.entries(b)) {
    if (v > score) { score = v; best = k; }
  }
  return best;
}

function terrainColor(x, z, h) {
  const b = sampleBiomes(x, z);
  const c = new THREE.Color();
  c.setHex(0x6f8f5a);
  c.lerp(new THREE.Color(0x8aa0a8), b.city);       // plaza stone-green mix
  c.lerp(new THREE.Color(0xc2b280), b.city * 0.35); // sand paths
  c.lerp(new THREE.Color(0x2f6b3a), b.forest);
  c.lerp(new THREE.Color(0x6b7280), b.mountain);
  c.lerp(new THREE.Color(0xd6d3d1), b.mountain * Math.max(0, (h - 12) / 14));
  c.lerp(new THREE.Color(0x3f7f5a), b.lake * 0.25);
  c.lerp(new THREE.Color(0xd2b48c), b.sea * 0.55);
  const n = (fbm(x * 0.1, z * 0.1) - 0.5) * 0.08;
  c.offsetHSL(0, 0, n);
  return c;
}

function makeTree(rng) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6),
    new THREE.MeshStandardMaterial({ color: 0x5b3a29, roughness: 0.9, metalness: 0 })
  );
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  g.add(trunk);
  const leafMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color().setHSL(0.28 + rng() * 0.08, 0.45, 0.28 + rng() * 0.1),
    roughness: 0.85
  });
  for (let i = 0; i < 3; i++) {
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(1.4 - i * 0.25, 2.1 - i * 0.2, 7), leafMat);
    canopy.position.y = 2.3 + i * 1.05;
    canopy.castShadow = true;
    g.add(canopy);
  }
  return g;
}

function makeBuilding(w, d, h, color) {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.05 })
  );
  mesh.position.y = h / 2;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function makeWaterPlane(size, color, opacity = 0.72) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(size, size, 1, 1),
    new THREE.MeshStandardMaterial({
      color,
      transparent: true,
      opacity,
      roughness: 0.2,
      metalness: 0.35,
      depthWrite: false
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Build the open world into `scene`.
 * Accepts optional `worldConfig` from data/realm/world.json for scalable content.
 * @returns world API with height sampling, markers, update, dispose
 */
export function createRealmWorld({ scene, worldConfig = null }) {
  const WORLD_SIZE = worldConfig?.size || DEFAULT_WORLD_SIZE;
  const HALF = WORLD_SIZE / 2;
  const SEG = worldConfig?.segment || DEFAULT_SEG;
  const chunkSize = worldConfig?.chunkSize || 64;

  const root = new THREE.Group();
  root.name = 'realmWorld';
  scene.add(root);

  // Sky + lighting
  scene.background = new THREE.Color(0x87b7d9);
  scene.fog = new THREE.Fog(0x9ec4df, 70, Math.max(160, WORLD_SIZE * 0.95));

  const hemi = new THREE.HemisphereLight(0xd9ecff, 0x4a5a3a, 0.85);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(0xfff2d6, 1.15);
  sun.position.set(-40, 70, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const shadowSpan = WORLD_SIZE * 0.5;
  sun.shadow.camera.left = -shadowSpan;
  sun.shadow.camera.right = shadowSpan;
  sun.shadow.camera.top = shadowSpan;
  sun.shadow.camera.bottom = -shadowSpan;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = WORLD_SIZE;
  root.add(sun);
  root.add(new THREE.AmbientLight(0xffffff, 0.22));

  // Heightmap terrain
  const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const h = sampleHeight(x, z);
    pos.setY(i, h);
    const col = terrainColor(x, z, h);
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 })
  );
  terrain.receiveShadow = true;
  root.add(terrain);

  // Sea disc (south)
  const sea = makeWaterPlane(160, 0x1d4f7a, 0.78);
  sea.position.set(0, -0.35, -105);
  root.add(sea);

  // Lake
  const lake = makeWaterPlane(48, 0x2a6f8f, 0.8);
  lake.position.set(-62, -0.55, 0);
  root.add(lake);

  // River ribbon
  const river = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 120, 1, 1),
    new THREE.MeshStandardMaterial({
      color: 0x3a7ea0, transparent: true, opacity: 0.75, roughness: 0.25, metalness: 0.3, depthWrite: false
    })
  );
  river.rotation.x = -Math.PI / 2;
  river.position.set(-10, -0.2, -10);
  root.add(river);

  // City buildings
  const cityGroup = new THREE.Group();
  const buildingColors = [0xd6d3d1, 0xe7e5e4, 0xcbd5e1, 0xf5f5f4, 0xa8a29e];
  const footprints = (worldConfig?.buildings?.length
    ? worldConfig.buildings
    : [
      [12, 10, 10, 8, 14], [16, -8, 8, 10, 18], [-14, 12, 9, 9, 12],
      [22, 16, 7, 7, 22], [-8, -14, 11, 8, 9], [8, 20, 6, 8, 16],
      [-18, -6, 8, 7, 11], [26, 2, 7, 9, 15]
    ]);
  for (const [bx, bz, w, d, h] of footprints) {
    const bld = makeBuilding(w, d, h, buildingColors[(Math.abs(bx * 3 + bz) | 0) % buildingColors.length]);
    bld.position.x = bx;
    bld.position.z = bz;
    bld.position.y = sampleHeight(bx, bz) + h / 2;
    // BoxGeometry already centers; remake positioning
    bld.position.y = sampleHeight(bx, bz);
    bld.geometry.translate(0, h / 2, 0);
    cityGroup.add(bld);
  }
  // Plaza ring
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(10, 10, 0.25, 32),
    new THREE.MeshStandardMaterial({ color: 0xb8c0c8, roughness: 0.85 })
  );
  plaza.position.y = sampleHeight(0, 0) + 0.12;
  plaza.receiveShadow = true;
  cityGroup.add(plaza);
  root.add(cityGroup);

  // Forest trees
  const trees = new THREE.Group();
  let seed = 42;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 90; i++) {
    const x = 36 + rng() * 70;
    const z = -30 + rng() * 70;
    if (dominantBiome(x, z) !== 'forest' && sampleBiomes(x, z).forest < 0.35) continue;
    const tree = makeTree(rng);
    const s = 0.75 + rng() * 0.7;
    tree.scale.setScalar(s);
    tree.position.set(x, sampleHeight(x, z), z);
    tree.rotation.y = rng() * Math.PI * 2;
    trees.add(tree);
  }
  root.add(trees);

  // Mountain rocks
  const rocks = new THREE.Group();
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.95 });
  for (let i = 0; i < 40; i++) {
    const x = -35 + rng() * 70;
    const z = 55 + rng() * 55;
    if (sampleBiomes(x, z).mountain < 0.35) continue;
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1.2 + rng() * 2.2, 0),
      rockMat
    );
    rock.position.set(x, sampleHeight(x, z) + 0.6, z);
    rock.rotation.set(rng(), rng(), rng());
    rock.castShadow = true;
    rocks.add(rock);
  }
  root.add(rocks);

  // Interactable markers
  const markers = {};
  function addMarker(id, x, z, color, label) {
    const h = sampleHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, h, z);
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.35, 0.35, 4.5, 10),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.35, depthWrite: false })
    );
    beam.position.y = 2.4;
    group.add(beam);
    const orb = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 16, 12),
      new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.8 })
    );
    orb.position.y = 4.6;
    group.add(orb);
    group.userData = { id, label, x, z };
    root.add(group);
    markers[id] = group;
    return group;
  }

  const markerDefs = worldConfig?.markers?.length
    ? worldConfig.markers
    : [
      { id: 'guide', x: 2, z: 4, color: '#38bdf8', label: 'Realm Guide' },
      { id: 'lake_dock', x: -58, z: 6, color: '#2dd4bf', label: 'Lake Dock' },
      { id: 'mountain_shrine', x: 10, z: 88, color: '#fbbf24', label: 'Mountain Shrine' },
      { id: 'boss_city', x: 18, z: 8, color: '#f472b6', label: 'Street Phantom', bossId: 'city_echo' },
      { id: 'boss_forest', x: 78, z: 12, color: '#4ade80', label: 'Verdant Fist', bossId: 'forest_echo' },
      { id: 'boss_peak', x: 12, z: 92, color: '#f97316', label: 'Peak Sovereign', bossId: 'peak_echo' }
    ];
  for (const m of markerDefs) {
    const group = addMarker(m.id, m.x, m.z, parseColor(m.color, 0x38bdf8), m.label || m.id);
    group.userData.bossId = m.bossId || null;
    group.userData.kind = m.kind || null;
  }

  // Relic pickups in forest
  const relics = [];
  const relicSpots = worldConfig?.relics?.length
    ? worldConfig.relics.map((r) => [r.x, r.z, r.id])
    : [
      [52, 8, 'relic_0'], [68, -6, 'relic_1'], [84, 22, 'relic_2'], [60, 28, 'relic_3'], [74, 4, 'relic_4']
    ];
  for (let i = 0; i < relicSpots.length; i++) {
    const [x, z, relicId] = relicSpots[i];
    const relic = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.55, 0),
      new THREE.MeshStandardMaterial({
        color: 0xa78bfa, emissive: 0x7c3aed, emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.4
      })
    );
    relic.position.set(x, sampleHeight(x, z) + 1.2, z);
    relic.userData = { relicId: relicId || `relic_${i}`, taken: false };
    root.add(relic);
    relics.push(relic);
  }

  // Soft clouds
  const clouds = new THREE.Group();
  const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55 });
  for (let i = 0; i < 12; i++) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(6 + rng() * 5, 10, 8), cloudMat);
    c.position.set(-90 + rng() * 180, 28 + rng() * 12, -90 + rng() * 180);
    c.scale.set(1.6, 0.45, 1);
    clouds.add(c);
  }
  root.add(clouds);

  const api = {
    size: WORLD_SIZE,
    half: HALF,
    chunkSize,
    config: worldConfig,
    root,
    markers,
    relics,
    sampleHeight,
    sampleBiomes,
    dominantBiome,
    clampToWorld(x, z) {
      return {
        x: clamp(x, -HALF + 4, HALF - 4),
        z: clamp(z, -HALF + 4, HALF - 4)
      };
    },
    update(t) {
      for (const relic of relics) {
        if (relic.userData.taken) continue;
        relic.rotation.y = t * 1.4;
        relic.position.y = sampleHeight(relic.position.x, relic.position.z) + 1.2 + Math.sin(t * 2 + relic.position.x) * 0.2;
      }
      for (const m of Object.values(markers)) {
        const orb = m.children[1];
        if (orb) orb.position.y = 4.6 + Math.sin(t * 2.2 + m.position.x) * 0.25;
      }
      clouds.rotation.y = t * 0.01;
      sea.material.opacity = 0.72 + Math.sin(t * 0.7) * 0.04;
      lake.material.opacity = 0.76 + Math.sin(t * 0.9 + 1) * 0.04;
    },
    dispose() {
      scene.remove(root);
      root.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    }
  };

  return api;
}
