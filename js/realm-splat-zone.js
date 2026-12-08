// One photoreal clearing. Spark 0.1.10 stays on Three r164.
// Spark 2's LoD stream needs Three r179+, which would break the vendored three-vrm build.
import * as THREE from './vendor/three/three.module.min.js';
import { createCollisionWorld } from './realm-collision.js';

const SPLAT_URL = 'assets/realm/forest-relics.sog';
const GROUND_URL = 'assets/realm/forest-relics-ground.json';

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
  spark.name = 'spark-renderer';
  scene.add(spark);
  scene.add(group);

  const relics = (ground.relics || []).map((spot, i) => {
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.28, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfde68a,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.6,
        roughness: 0.35
      })
    );
    const y = heightSampler(ground)(spot.x, spot.z);
    mesh.position.set(spot.x, y + 0.7, spot.z);
    mesh.userData = { id: `clearing_relic_${i}`, taken: false };
    mesh.castShadow = false;
    group.add(mesh);
    return mesh;
  });

  const exit = new THREE.Group();
  exit.name = 'clearing-exit';
  const exitSpot = ground.exit || { x: 0, z: -3 };
  const exitY = heightSampler(ground)(exitSpot.x, exitSpot.z);
  exit.position.set(exitSpot.x, exitY, exitSpot.z);
  exit.userData = { id: 'splat-exit', label: 'Leave the clearing', kind: 'splat-exit' };
  const exitRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.9, 0.06, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xfde68a })
  );
  exitRing.rotation.x = Math.PI / 2;
  exitRing.position.y = 0.08;
  exit.add(exitRing);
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
