// Procedural Realm Quest characters — cartoon toon shading, clear neck, male/female kits.
import * as THREE from './vendor/three/three.module.min.js';
import { mergeGeometries } from './vendor/three/BufferGeometryUtils.js';

/** Shared 3-step cel shade ramp (black / mid / lit) for MeshToonMaterial. */
let sharedGradientMap = null;
const MATERIAL_CACHE = new Map();
let sharedOutlineMaterial = null;

function outlineMaterial() {
  if (sharedOutlineMaterial) return sharedOutlineMaterial;
  sharedOutlineMaterial = new THREE.MeshBasicMaterial({
    color: 0x1a1520,
    side: THREE.BackSide
  });
  sharedOutlineMaterial.userData.shared = true;
  return sharedOutlineMaterial;
}

function toonGradientMap() {
  if (sharedGradientMap) return sharedGradientMap;
  const data = new Uint8Array([
    90, 90, 95, 255,
    170, 170, 175, 255,
    255, 255, 255, 255
  ]);
  const tex = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  sharedGradientMap = tex;
  return sharedGradientMap;
}

function mat(color, opts = {}) {
  const key = [
    color,
    opts.basic ? 1 : 0,
    opts.emissive || 0,
    opts.emissiveIntensity || 0,
    opts.transparent ? 1 : 0,
    opts.opacity ?? 1,
    opts.depthWrite === false ? 0 : 1
  ].join('|');
  const cached = MATERIAL_CACHE.get(key);
  if (cached) return cached;
  const material = opts.basic
    ? new THREE.MeshBasicMaterial({
      color,
      transparent: !!opts.transparent,
      opacity: opts.opacity ?? 1,
      depthWrite: opts.depthWrite !== false
    })
    : new THREE.MeshToonMaterial({
      color,
      gradientMap: toonGradientMap(),
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0
    });
  material.userData.shared = true;
  MATERIAL_CACHE.set(key, material);
  return material;
}

function limb(geo, material, name) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/** Soft black outline (inverted hull) for cartoon edges. */
function withOutline(mesh, scale = 1.06) {
  if (!mesh?.geometry) return mesh;
  const outline = new THREE.Mesh(mesh.geometry, outlineMaterial());
  outline.name = `${mesh.name || 'mesh'}_outline`;
  outline.scale.setScalar(scale);
  outline.castShadow = false;
  outline.receiveShadow = false;
  mesh.add(outline);
  return mesh;
}

function hex(v, fallback = 0xffffff) {
  if (typeof v === 'number') return v >>> 0;
  if (typeof v === 'string') {
    const n = parseInt(v.replace('#', ''), 16);
    return Number.isFinite(n) ? (n >>> 0) : fallback;
  }
  return fallback;
}

function shade(color, factor) {
  const c = new THREE.Color(color);
  if (factor >= 1) c.multiplyScalar(Math.min(factor, 1.8));
  else c.lerp(new THREE.Color(0x000000), 1 - factor);
  return c.getHex();
}

function resolveFigure(v = {}) {
  const raw = String(v.figure || v.bodyStyle || v.gender || '').toLowerCase();
  if (raw === 'feminine' || raw === 'female' || raw === 'f') return 'feminine';
  if (raw === 'masculine' || raw === 'male' || raw === 'm') return 'masculine';
  if (['long', 'bun', 'ponytail', 'bob', 'wavy', 'android18_bob'].includes(v.hairStyle)) return 'feminine';
  return 'masculine';
}

const HAIR_BUILDERS = {
  // Hair sits on the CROWN — leaves forehead/face open so the head reads clearly
  short(color, figure) {
    const g = new THREE.Group();
    const m = mat(color);
    const dark = mat(shade(color, 0.7));
    // Full scalp bowl — covers crown + back so rear camera isn't bald
    const cap = withOutline(limb(new THREE.SphereGeometry(0.205, 16, 12), m, 'hair_cap'), 1.05);
    cap.scale.set(1.08, 0.78, 1.12);
    cap.position.set(0, 0.06, -0.02);
    g.add(cap);
    const back = withOutline(limb(new THREE.SphereGeometry(0.16, 12, 10), dark, 'hair_back'), 1.04);
    back.scale.set(1.15, 0.85, 0.7);
    back.position.set(0, -0.02, -0.12);
    g.add(back);
    const fringe = withOutline(limb(new THREE.BoxGeometry(0.24, 0.045, 0.07), m, 'fringe'), 1.04);
    fringe.position.set(0, 0.1, 0.14);
    fringe.rotation.x = -0.35;
    g.add(fringe);
    if (figure === 'masculine') {
      [[-0.17, 0.0, 0.04], [0.17, 0.0, 0.04]].forEach(([x, y, z], i) => {
        const s = withOutline(limb(new THREE.BoxGeometry(0.055, 0.09, 0.1), dark, `sideburn_${i}`), 1.04);
        s.position.set(x, y, z);
        g.add(s);
      });
    }
    return g;
  },
  undercut(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const dark = mat(shade(color, 0.75));
    const top = withOutline(limb(new THREE.SphereGeometry(0.19, 14, 10), m, 'hair_top'), 1.05);
    top.scale.set(1.0, 0.55, 1.05);
    top.position.set(0, 0.1, 0);
    g.add(top);
    const back = withOutline(limb(new THREE.SphereGeometry(0.14, 10, 8), dark, 'hair_back'), 1.04);
    back.scale.set(1.1, 0.7, 0.65);
    back.position.set(0, 0.0, -0.12);
    g.add(back);
    const sweep = withOutline(limb(new THREE.BoxGeometry(0.24, 0.08, 0.16), m, 'sweep'), 1.04);
    sweep.position.set(0.05, 0.14, 0.05);
    sweep.rotation.set(-0.35, 0.2, 0.25);
    g.add(sweep);
    return g;
  },
  spiky(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const base = withOutline(limb(new THREE.SphereGeometry(0.18, 12, 10), m, 'hair_base'), 1.04);
    base.position.set(0, 0.06, -0.02);
    base.scale.set(1.05, 0.65, 1.05);
    g.add(base);
    for (let i = 0; i < 7; i++) {
      const spike = withOutline(limb(new THREE.ConeGeometry(0.05, 0.22, 6), m, `spike_${i}`), 1.05);
      const a = (i / 7) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.1, 0.18 + (i % 2) * 0.03, Math.sin(a) * 0.08 - 0.02);
      spike.rotation.z = Math.cos(a) * 0.5;
      spike.rotation.x = -0.5;
      g.add(spike);
    }
    return g;
  },
  long(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const soft = mat(shade(color, 1.06));
    const top = withOutline(limb(new THREE.SphereGeometry(0.2, 16, 12), m, 'hair_top'), 1.05);
    top.scale.set(1.08, 0.7, 1.1);
    top.position.y = 0.12;
    g.add(top);
    // Back fall — behind the neck, not swallowing the torso front
    const curtain = withOutline(limb(new THREE.CapsuleGeometry(0.11, 0.38, 6, 10), soft, 'curtain'), 1.04);
    curtain.position.set(0, -0.08, -0.14);
    curtain.scale.set(1.25, 1, 0.7);
    g.add(curtain);
    [[-0.12, 0.02, 0.12], [0.12, 0.02, 0.12]].forEach(([x, y, z], i) => {
      const lock = withOutline(limb(new THREE.CapsuleGeometry(0.035, 0.2, 4, 8), m, `front_lock_${i}`), 1.04);
      lock.position.set(x, y, z);
      lock.rotation.x = 0.35;
      g.add(lock);
    });
    return g;
  },
  wavy(color) {
    const g = HAIR_BUILDERS.long(color);
    const m = mat(color);
    for (let i = 0; i < 4; i++) {
      const wave = withOutline(limb(new THREE.SphereGeometry(0.06, 10, 8), m, `wave_${i}`), 1.04);
      wave.position.set((i % 2 ? 1 : -1) * 0.15, -0.12 - i * 0.05, -0.14);
      g.add(wave);
    }
    return g;
  },
  ponytail(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const top = withOutline(limb(new THREE.SphereGeometry(0.19, 14, 12), m, 'hair_top'), 1.05);
    top.scale.set(1.08, 0.65, 1.05);
    top.position.y = 0.12;
    g.add(top);
    const fringe = withOutline(limb(new THREE.BoxGeometry(0.26, 0.055, 0.08), m, 'fringe'), 1.04);
    fringe.position.set(0, 0.1, 0.15);
    fringe.rotation.x = -0.5;
    g.add(fringe);
    const tie = withOutline(limb(new THREE.SphereGeometry(0.055, 10, 8), mat(shade(color, 0.65)), 'tie'), 1.04);
    tie.position.set(0, 0.12, -0.15);
    g.add(tie);
    const tail = withOutline(limb(new THREE.CapsuleGeometry(0.06, 0.36, 5, 8), m, 'tail'), 1.04);
    tail.position.set(0, -0.08, -0.2);
    tail.rotation.x = 0.55;
    g.add(tail);
    return g;
  },
  bun(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const top = withOutline(limb(new THREE.SphereGeometry(0.185, 14, 12), m, 'hair_top'), 1.05);
    top.scale.set(1.08, 0.62, 1.05);
    top.position.y = 0.11;
    g.add(top);
    const bun = withOutline(limb(new THREE.SphereGeometry(0.1, 12, 10), m, 'bun'), 1.05);
    bun.position.set(0, 0.22, -0.1);
    g.add(bun);
    const stick = limb(
      new THREE.CylinderGeometry(0.012, 0.012, 0.2, 6),
      mat(0xf8fafc),
      'hair_stick'
    );
    stick.position.copy(bun.position);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = 0.4;
    g.add(stick);
    return g;
  },
  bob(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const bowl = withOutline(limb(new THREE.SphereGeometry(0.21, 16, 12), m, 'bob'), 1.05);
    bowl.scale.set(1.1, 0.85, 1.1);
    bowl.position.y = 0.04;
    g.add(bowl);
    const fringe = withOutline(limb(new THREE.BoxGeometry(0.28, 0.06, 0.08), m, 'fringe'), 1.04);
    fringe.position.set(0, 0.1, 0.15);
    fringe.rotation.x = -0.35;
    g.add(fringe);
    return g;
  },
  bald() {
    return new THREE.Group();
  },
  // —— Anime fighter silhouettes (procedural homage kits) ——
  goku_spike(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const dark = mat(shade(color, 0.7));
    // Full black scalp mass under the spikes
    const scalp = withOutline(limb(new THREE.SphereGeometry(0.19, 14, 12), dark, 'goku_scalp'), 1.04);
    scalp.scale.set(1.1, 0.78, 1.12);
    scalp.position.set(0, 0.05, -0.03);
    g.add(scalp);
    // Adult Goku: tall wild spikes leaning back, denser crown
    // [x, y, z, radius, height, rotZ, rotX]
    const spikes = [
      [0.0, 0.34, 0.02, 0.07, 0.46, 0.0, -0.55],
      [-0.07, 0.3, 0.06, 0.055, 0.36, 0.4, -0.45],
      [0.08, 0.3, 0.05, 0.055, 0.36, -0.42, -0.45],
      [-0.13, 0.24, 0.0, 0.048, 0.3, 0.85, -0.25],
      [0.14, 0.24, -0.02, 0.048, 0.3, -0.9, -0.25],
      [-0.16, 0.18, -0.06, 0.042, 0.24, 1.15, 0.05],
      [0.16, 0.18, -0.06, 0.042, 0.24, -1.15, 0.05],
      [0.0, 0.22, -0.12, 0.06, 0.32, 0.05, 0.65],
      [-0.1, 0.16, -0.14, 0.045, 0.26, 0.55, 0.7],
      [0.1, 0.16, -0.14, 0.045, 0.26, -0.55, 0.7],
      [0.0, 0.12, -0.16, 0.05, 0.22, 0.0, 0.9],
      [-0.05, 0.26, 0.1, 0.04, 0.2, 0.2, -0.9],
      [0.06, 0.26, 0.1, 0.04, 0.2, -0.25, -0.9]
    ];
    spikes.forEach(([x, y, z, r, h, rotZ, rotX], i) => {
      const spike = withOutline(limb(new THREE.ConeGeometry(r, h, 7), m, `goku_spike_${i}`), 1.05);
      spike.position.set(x, y, z);
      spike.rotation.z = rotZ;
      spike.rotation.x = rotX;
      g.add(spike);
    });
    return g;
  },
  vegeta_peak(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const dark = mat(shade(color, 0.68));
    const scalp = withOutline(limb(new THREE.SphereGeometry(0.19, 14, 12), dark, 'vegeta_scalp'), 1.04);
    scalp.scale.set(1.08, 0.82, 1.1);
    scalp.position.set(0, 0.04, -0.02);
    g.add(scalp);
    // Sharp widow's peak diving into the brow (classic Vegeta V)
    const peak = withOutline(limb(new THREE.ConeGeometry(0.045, 0.32, 7), m, 'vegeta_peak'), 1.05);
    peak.position.set(0, 0.1, 0.17);
    peak.rotation.x = -1.55;
    g.add(peak);
    const peakRoot = withOutline(limb(new THREE.ConeGeometry(0.08, 0.2, 7), m, 'vegeta_peak_root'), 1.05);
    peakRoot.position.set(0, 0.15, 0.05);
    peakRoot.rotation.x = -0.45;
    g.add(peakRoot);
    // Clear V gap: side fringe panels leave center peak visible
    [-1, 1].forEach((side) => {
      const panel = withOutline(limb(new THREE.BoxGeometry(0.1, 0.05, 0.06), m, side < 0 ? 'vegeta_brow_l' : 'vegeta_brow_r'), 1.04);
      panel.position.set(side * 0.09, 0.1, 0.14);
      panel.rotation.set(-0.35, 0, side * 0.2);
      g.add(panel);
    });
    // Compact swept-up wings — denser, less wild than Goku
    const wings = [
      [-1, 0.24, 0.0, 0.055, 0.36, 0.85, -0.35],
      [1, 0.24, 0.0, 0.055, 0.36, -0.85, -0.35],
      [-1, 0.3, -0.04, 0.05, 0.32, 1.05, -0.2],
      [1, 0.3, -0.04, 0.05, 0.32, -1.05, -0.2],
      [-1, 0.2, -0.08, 0.045, 0.26, 0.7, 0.05],
      [1, 0.2, -0.08, 0.045, 0.26, -0.7, 0.05],
      [-1, 0.14, -0.1, 0.04, 0.2, 0.5, 0.25],
      [1, 0.14, -0.1, 0.04, 0.2, -0.5, 0.25]
    ];
    wings.forEach(([side, y, z, r, h, rotZ, rotX], i) => {
      const wing = withOutline(limb(new THREE.ConeGeometry(r, h, 6), m, `vegeta_wing_${i}`), 1.05);
      wing.position.set(side * 0.1, y, z);
      wing.rotation.z = rotZ;
      wing.rotation.x = rotX;
      g.add(wing);
    });
    const back = withOutline(limb(new THREE.ConeGeometry(0.055, 0.28, 6), m, 'vegeta_back'), 1.05);
    back.position.set(0, 0.18, -0.14);
    back.rotation.x = 0.85;
    g.add(back);
    return g;
  },
  // Blonde bob + straight fringe — Android 18 silhouette (face kept open)
  android18_bob(color) {
    const g = new THREE.Group();
    const m = mat(color);
    const soft = mat(shade(color, 1.08));
    const dark = mat(shade(color, 0.85));
    // Crown bowl only — raised so it never swallows the eyes
    const bowl = withOutline(limb(new THREE.SphereGeometry(0.2, 16, 12), m, 'a18_bowl'), 1.05);
    bowl.scale.set(1.12, 0.72, 1.08);
    bowl.position.set(0, 0.1, -0.02);
    g.add(bowl);
    // Chin-length side curtains (beside the face, not over it)
    [-1, 1].forEach((side) => {
      const lock = withOutline(
        limb(new THREE.CapsuleGeometry(0.04, 0.18, 5, 8), soft, side < 0 ? 'a18_side_l' : 'a18_side_r'),
        1.04
      );
      lock.position.set(side * 0.16, 0.0, 0.02);
      lock.rotation.z = side * 0.12;
      g.add(lock);
    });
    // Thin fringe on the brow line — above the eyes (no outline; avoids flat bar artifacts)
    const fringe = limb(new THREE.BoxGeometry(0.26, 0.035, 0.055), dark, 'a18_fringe');
    fringe.position.set(0, 0.12, 0.15);
    fringe.rotation.x = -0.18;
    g.add(fringe);
    // Soft back volume
    const back = withOutline(limb(new THREE.SphereGeometry(0.13, 12, 10), soft, 'a18_back'), 1.04);
    back.scale.set(1.25, 0.95, 0.75);
    back.position.set(0, 0.02, -0.13);
    g.add(back);
    return g;
  },
  // Keep old id as alias so saved progress / caches don't break
  slick17(color) {
    return HAIR_BUILDERS.android18_bob(color);
  },
  piccolo_antenna(color) {
    // Bald green head + antennae; color ignored for scalp (skin shows through)
    const g = new THREE.Group();
    const antennaMat = mat(shade(color, 1.05));
    [-1, 1].forEach((side) => {
      const ant = withOutline(
        limb(new THREE.CylinderGeometry(0.012, 0.018, 0.18, 6), antennaMat, side < 0 ? 'antenna_l' : 'antenna_r'),
        1.06
      );
      ant.position.set(side * 0.06, 0.2, 0.02);
      ant.rotation.z = side * 0.35;
      ant.rotation.x = -0.25;
      g.add(ant);
      const tip = withOutline(limb(new THREE.SphereGeometry(0.02, 8, 6), antennaMat, `antenna_tip_${side}`), 1.05);
      tip.position.set(side * 0.09, 0.29, 0.0);
      g.add(tip);
    });
    return g;
  },
  frieza_dome(color) {
    const g = new THREE.Group();
    const shell = mat(shade(color, 1.15));
    const purple = mat(0xa855f7);
    // White cranial shell plates
    const dome = withOutline(limb(new THREE.SphereGeometry(0.2, 14, 10), shell, 'frieza_dome'), 1.04);
    dome.scale.set(1.05, 0.7, 1.05);
    dome.position.y = 0.08;
    g.add(dome);
    [-1, 1].forEach((side) => {
      const horn = withOutline(limb(new THREE.ConeGeometry(0.035, 0.16, 6), purple, side < 0 ? 'horn_l' : 'horn_r'), 1.06);
      horn.position.set(side * 0.12, 0.2, -0.02);
      horn.rotation.z = side * 0.55;
      horn.rotation.x = -0.2;
      g.add(horn);
    });
    return g;
  }
};

/** Extra head/body props for anime fighter kits. */
function applyHeadFeatures(head, features = {}, { skin, accent, buildScale }) {
  if (features.scouter) {
    // Orange lens over the RIGHT eye (classic Vegeta scouter)
    const lens = withOutline(
      limb(new THREE.SphereGeometry(0.048 * buildScale, 12, 10), mat(0xf97316, { emissive: 0xea580c, emissiveIntensity: 0.65 }), 'scouter_lens'),
      1.06
    );
    lens.scale.set(0.55, 1.05, 0.35);
    lens.position.set(0.08 * buildScale, 0.035 * buildScale, 0.195 * buildScale);
    head.add(lens);
    const housing = withOutline(
      limb(new THREE.BoxGeometry(0.05 * buildScale, 0.04 * buildScale, 0.06 * buildScale), mat(0xe2e8f0), 'scouter_housing'),
      1.04
    );
    housing.position.set(0.13 * buildScale, 0.035 * buildScale, 0.16 * buildScale);
    housing.rotation.y = 0.45;
    head.add(housing);
    const band = withOutline(
      limb(new THREE.BoxGeometry(0.03 * buildScale, 0.022 * buildScale, 0.18 * buildScale), mat(0xcbd5e1), 'scouter_band'),
      1.04
    );
    band.position.set(0.16 * buildScale, 0.035 * buildScale, 0.04 * buildScale);
    band.rotation.y = 0.35;
    head.add(band);
  }
  if (features.cheekMarks) {
    [-1, 1].forEach((side) => {
      const mark = limb(
        new THREE.BoxGeometry(0.035 * buildScale, 0.08 * buildScale, 0.02 * buildScale),
        mat(0x7c3aed),
        `cheek_mark_${side}`
      );
      mark.position.set(side * 0.12 * buildScale, -0.02 * buildScale, 0.16 * buildScale);
      head.add(mark);
    });
  }
  if (features.earsPointed) {
    [-1, 1].forEach((side) => {
      const ear = withOutline(
        limb(new THREE.ConeGeometry(0.035 * buildScale, 0.1 * buildScale, 6), mat(skin), side < 0 ? 'point_ear_l' : 'point_ear_r'),
        1.05
      );
      ear.position.set(side * 0.2 * buildScale, 0.02 * buildScale, 0);
      ear.rotation.z = side * -0.4;
      head.add(ear);
    });
  }
  if (features.turban) {
    const wrap = withOutline(
      limb(new THREE.SphereGeometry(0.22 * buildScale, 14, 10), mat(0xf8fafc), 'turban'),
      1.04
    );
    wrap.scale.set(1.05, 0.75, 1.05);
    wrap.position.y = 0.1 * buildScale;
    head.add(wrap);
  }
}

function applyOutfitKit(ctx) {
  const {
    style, torso, hips, chest, chestTopY, head,
    outfit, pants, accent, undershirt, gloves, cape, boots,
    buildScale, metrics, figure
  } = ctx;
  const under = undershirt ?? shade(outfit, 0.65);
  const glove = gloves ?? 0xf8fafc;
  const capeCol = cape ?? 0xf8fafc;

  if (style === 'gi') {
    // Blue undershirt peeking at collar + chest V
    const underMesh = withOutline(
      limb(new THREE.CylinderGeometry(0.09 * buildScale * metrics.neck, 0.12 * buildScale, 0.1 * buildScale, 12), mat(under), 'undershirt'),
      1.04
    );
    underMesh.position.y = chestTopY - 0.02 * buildScale;
    torso.add(underMesh);
    const underV = withOutline(
      limb(new THREE.BoxGeometry(0.16 * buildScale, 0.2 * buildScale, 0.06 * buildScale), mat(under), 'undershirt_v'),
      1.04
    );
    underV.position.set(0, 0.32 * buildScale, 0.13 * buildScale);
    torso.add(underV);
    // Gi lapels / open front
    [-1, 1].forEach((side) => {
      const lapel = withOutline(
        limb(new THREE.BoxGeometry(0.09 * buildScale, 0.32 * buildScale, 0.045 * buildScale), mat(shade(outfit, 1.05)), `gi_lapel_${side}`),
        1.04
      );
      lapel.position.set(side * 0.09 * buildScale, 0.28 * buildScale, 0.125 * buildScale);
      lapel.rotation.z = side * 0.28;
      torso.add(lapel);
    });
    // Blue training sash (obi)
    const sash = withOutline(
      limb(new THREE.TorusGeometry(0.2 * buildScale * metrics.waist, 0.04, 6, 16), mat(accent), 'gi_sash'),
      1.05
    );
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.02;
    torso.add(sash);
    // Dark wristbands (classic Goku)
    ctx.wristbandColor = glove;
  } else if (style === 'saiyan_armor') {
    // Classic white battle armor over blue bodysuit — tapered chest plate
    const plate = withOutline(
      limb(new THREE.BoxGeometry(0.36 * buildScale * metrics.shoulder, 0.22 * buildScale, 0.15 * buildScale), mat(0xf8fafc), 'armor_plate'),
      1.04
    );
    plate.position.set(0, 0.33 * buildScale, 0.04 * buildScale);
    torso.add(plate);
    const ab = withOutline(
      limb(new THREE.BoxGeometry(0.26 * buildScale, 0.15 * buildScale, 0.13 * buildScale), mat(0xf1f5f9), 'armor_abs'),
      1.04
    );
    ab.position.set(0, 0.15 * buildScale, 0.03 * buildScale);
    torso.add(ab);
    // Gold chest disk (Saiyan armor jewel)
    const jewel = withOutline(
      limb(new THREE.SphereGeometry(0.045 * buildScale, 12, 10), mat(0xfacc15), 'armor_jewel'),
      1.05
    );
    jewel.scale.set(1.35, 1.1, 0.55);
    jewel.position.set(0, 0.36 * buildScale, 0.13 * buildScale);
    torso.add(jewel);
    [-1, 1].forEach((side) => {
      const spaulder = withOutline(
        limb(new THREE.SphereGeometry(0.11 * buildScale, 10, 8), mat(0xf8fafc), side < 0 ? 'spaulder_l' : 'spaulder_r'),
        1.05
      );
      spaulder.scale.set(1.3, 0.72, 0.95);
      spaulder.position.set(side * 0.25 * buildScale * metrics.shoulder, chestTopY - 0.01 * buildScale, 0);
      torso.add(spaulder);
    });
    ctx.wristbandColor = glove;
    ctx.bootOverride = boots;
  } else if (style === 'android' || style === 'android18') {
    // Android 18: black sleeveless crop top + gold trim, feminine bust, blue jeans silhouette
    if (figure === 'feminine') {
      const bust = withOutline(
        limb(new THREE.SphereGeometry(0.095 * buildScale, 12, 10), mat(shade(outfit, 1.08)), 'bust'),
        1.04
      );
      bust.scale.set(1.55, 0.68, 0.85);
      bust.position.set(0, 0.3 * buildScale, 0.09 * buildScale);
      torso.add(bust);
      const hipFlare = withOutline(
        limb(
          new THREE.SphereGeometry(0.16 * buildScale, 12, 10),
          mat(pants),
          'hip_flare'
        ),
        1.03
      );
      hipFlare.scale.set(1.3, 0.5, 0.9);
      hipFlare.position.y = -0.02;
      hips.add(hipFlare);
    }
    const top = withOutline(
      limb(
        new THREE.BoxGeometry(0.28 * buildScale * metrics.shoulder, 0.18 * buildScale, 0.1 * buildScale),
        mat(outfit),
        'android_jacket'
      ),
      1.035
    );
    top.position.set(0, 0.32 * buildScale, 0.02 * buildScale);
    torso.add(top);
    // Gold zipper / trim lines
    [-1, 1].forEach((side) => {
      const trim = limb(
        new THREE.BoxGeometry(0.025 * buildScale, 0.2 * buildScale, 0.02 * buildScale),
        mat(accent),
        `gold_trim_${side}`
      );
      trim.position.set(side * 0.08 * buildScale, 0.3 * buildScale, 0.1 * buildScale);
      torso.add(trim);
    });
    // Midriff crop hint under the top
    const midriff = withOutline(
      limb(
        new THREE.CylinderGeometry(0.11 * buildScale * metrics.waist, 0.13 * buildScale, 0.08 * buildScale, 12),
        mat(ctx.skin ?? 0xf2c7a8),
        'android_midriff'
      ),
      1.04
    );
    midriff.position.y = 0.12 * buildScale;
    torso.add(midriff);
    // Slim gold belt
    const belt = withOutline(
      limb(new THREE.TorusGeometry(0.16 * buildScale * metrics.waist, 0.02, 6, 16), mat(accent), 'android_belt'),
      1.05
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.02;
    torso.add(belt);
    void under;
  } else if (style === 'namekian') {
    const sash = withOutline(
      limb(new THREE.TorusGeometry(0.18 * buildScale * metrics.waist, 0.03, 6, 16), mat(0xf8fafc), 'namek_obi'),
      1.05
    );
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.02;
    torso.add(sash);
    // White cape
    const capeMesh = withOutline(
      limb(new THREE.BoxGeometry(0.42 * buildScale, 0.55 * buildScale, 0.04 * buildScale), mat(capeCol), 'cape'),
      1.03
    );
    capeMesh.position.set(0, 0.12 * buildScale, -0.16 * buildScale);
    capeMesh.rotation.x = 0.15;
    torso.add(capeMesh);
    const collar = withOutline(
      limb(new THREE.TorusGeometry(0.12 * buildScale, 0.03 * buildScale, 6, 14), mat(capeCol), 'cape_collar'),
      1.04
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = chestTopY;
    torso.add(collar);
  } else if (style === 'frieza') {
    // Bio-armor chest plates
    const carapace = withOutline(
      limb(new THREE.SphereGeometry(0.2 * buildScale, 12, 10), mat(0xf8fafc), 'frieza_shell'),
      1.04
    );
    carapace.scale.set(1.15 * metrics.shoulder, 0.85, 0.95);
    carapace.position.set(0, 0.3 * buildScale, 0.02 * buildScale);
    torso.add(carapace);
    const belly = withOutline(
      limb(new THREE.SphereGeometry(0.12 * buildScale, 10, 8), mat(0xe9d5ff), 'frieza_belly'),
      1.04
    );
    belly.scale.set(1.3, 0.8, 1);
    belly.position.set(0, 0.14 * buildScale, 0.06 * buildScale);
    torso.add(belly);
    // Shoulder bulbs
    [-1, 1].forEach((side) => {
      const bulb = withOutline(
        limb(new THREE.SphereGeometry(0.09 * buildScale, 10, 8), mat(0xf8fafc), side < 0 ? 'bulb_l' : 'bulb_r'),
        1.05
      );
      bulb.position.set(side * 0.24 * buildScale, chestTopY - 0.02 * buildScale, 0);
      torso.add(bulb);
    });
    // Tail stub (cosmetic)
    const tail = withOutline(
      limb(new THREE.CapsuleGeometry(0.04 * buildScale, 0.35 * buildScale, 4, 8), mat(ctx.skin ?? 0xf5d0fe), 'frieza_tail'),
      1.04
    );
    tail.position.set(0, 0.05 * buildScale, -0.22 * buildScale);
    tail.rotation.x = 0.9;
    hips.add(tail);
  }

  return ctx;
}

function figureMetrics(figure, build) {
  const base = figure === 'feminine'
    ? {
      shoulder: 0.9,
      chestR: 0.15,
      chestLen: 0.18,
      waist: 0.78,
      hip: 1.16,
      legSpread: 1.1,
      armSpread: 0.92,
      head: 1.04,
      jaw: 0.92,
      neck: 0.95,
      limbThin: 0.9
    }
    : {
      shoulder: 1.08,
      chestR: 0.17,
      chestLen: 0.2,
      waist: 1.0,
      hip: 0.94,
      legSpread: 0.96,
      armSpread: 1.06,
      head: 1.02,
      jaw: 1.06,
      neck: 1.02,
      limbThin: 1.04
    };

  const buildMul = build === 'compact' ? 0.92
    : build === 'tall' ? 1.08
      : build === 'bulky' ? 1.12
        : 1;
  return { ...base, buildMul };
}

function buildFace(head, {
  skin, eyeColor, figure, buildScale, metrics, glam = false
}) {
  const skinMat = mat(skin);
  const pretty = figure === 'feminine' || glam;

  const jaw = withOutline(
    limb(
      new THREE.SphereGeometry(0.145 * buildScale * metrics.jaw, 12, 10),
      skinMat,
      'jaw'
    ),
    1.04
  );
  jaw.scale.set(pretty ? 0.98 : 1.02, pretty ? 0.62 : 0.8, pretty ? 0.9 : 0.88);
  jaw.position.set(0, pretty ? -0.06 * buildScale : -0.07 * buildScale, 0.015);
  head.add(jaw);

  // Ears clear of hair bowl
  [-1, 1].forEach((side) => {
    const ear = withOutline(
      limb(new THREE.SphereGeometry(0.042 * buildScale, 8, 6), skinMat, side < 0 ? 'ear_l' : 'ear_r'),
      1.05
    );
    ear.scale.set(0.5, 1.15, 0.65);
    ear.position.set(side * 0.195 * buildScale * metrics.head, -0.01, 0);
    head.add(ear);
  });

  // Cartoon brows — softer arch for glam / feminine
  const browMat = mat(shade(skin, pretty ? 0.35 : 0.45));
  [-1, 1].forEach((side) => {
    const brow = limb(
      new THREE.CapsuleGeometry(0.011 * buildScale, (pretty ? 0.075 : 0.07) * buildScale, 3, 6),
      browMat,
      `brow_${side}`
    );
    brow.rotation.z = Math.PI / 2 + side * (pretty ? 0.32 : 0.08);
    brow.position.set(side * 0.075 * buildScale, (pretty ? 0.09 : 0.08) * buildScale, 0.155 * buildScale);
    head.add(brow);
  });

  // Big cartoon eyes — larger + lashier when glam / feminine
  const sclera = mat(0xfffaf5);
  const iris = mat(eyeColor);
  const pupil = mat(0x111827);
  const shine = mat(0xffffff, { basic: true });
  const eyeSize = glam ? 0.056 : pretty ? 0.052 : 0.048;
  [-1, 1].forEach((side, i) => {
    const eye = new THREE.Group();
    eye.name = `eye_${i}`;
    eye.position.set(side * (pretty ? 0.07 : 0.072) * buildScale, (pretty ? 0.025 : 0.02) * buildScale, 0.17 * buildScale);
    const white = new THREE.Mesh(new THREE.SphereGeometry(eyeSize * buildScale, 12, 10), sclera);
    white.scale.set(1.05, pretty ? 1.35 : 1.12, 0.55);
    eye.add(white);
    const ir = new THREE.Mesh(new THREE.SphereGeometry((glam ? 0.032 : 0.028) * buildScale, 12, 10), iris);
    ir.position.z = 0.014 * buildScale;
    eye.add(ir);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.013 * buildScale, 8, 6), pupil);
    pu.position.z = 0.024 * buildScale;
    eye.add(pu);
    const hi = new THREE.Mesh(new THREE.SphereGeometry((glam ? 0.01 : 0.008) * buildScale, 6, 6), shine);
    hi.position.set(0.01 * buildScale, 0.012 * buildScale, 0.03 * buildScale);
    eye.add(hi);
    if (pretty) {
      const lash = limb(
        new THREE.BoxGeometry((glam ? 0.095 : 0.08) * buildScale, (glam ? 0.016 : 0.012) * buildScale, 0.02 * buildScale),
        mat(0x1e293b),
        'lash'
      );
      lash.position.set(0, 0.045 * buildScale, 0.01 * buildScale);
      eye.add(lash);
      if (glam) {
        const lower = limb(
          new THREE.BoxGeometry(0.06 * buildScale, 0.008 * buildScale, 0.015 * buildScale),
          mat(0x1e293b),
          'lash_lower'
        );
        lower.position.set(0, -0.035 * buildScale, 0.01 * buildScale);
        eye.add(lower);
      }
    }
    head.add(eye);
  });

  const nose = withOutline(
    limb(
      new THREE.SphereGeometry((pretty ? 0.024 : 0.028) * buildScale, 8, 6),
      mat(shade(skin, 0.9)),
      'nose'
    ),
    1.05
  );
  nose.scale.set(0.85, 1.1, 1.2);
  nose.position.set(0, -0.02 * buildScale, 0.195 * buildScale);
  head.add(nose);

  const lipColor = pretty ? (glam ? 0xdb2777 : 0xe11d48) : shade(skin, 0.8);
  const lips = limb(
    new THREE.SphereGeometry((glam ? 0.042 : 0.038) * buildScale, 10, 8),
    mat(lipColor),
    'lips'
  );
  lips.scale.set(pretty ? 1.35 : 1.25, pretty ? (glam ? 0.5 : 0.42) : 0.32, 0.65);
  lips.position.set(0, -0.095 * buildScale, 0.165 * buildScale);
  head.add(lips);

  if (pretty) {
    [-1, 1].forEach((side) => {
      const blush = new THREE.Mesh(
        new THREE.CircleGeometry((glam ? 0.048 : 0.04) * buildScale, 12),
        new THREE.MeshBasicMaterial({
          color: 0xf9a8d4,
          transparent: true,
          opacity: glam ? 0.42 : 0.32,
          depthWrite: false
        })
      );
      blush.position.set(side * 0.11 * buildScale, -0.03 * buildScale, 0.178 * buildScale);
      head.add(blush);
    });
  }
}

/** Bake a static prop group (hair) into one mesh per material. Keeps object names for tests. */
function mergeStaticGroup(group) {
  if (!group?.traverse) return;
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map();
  const names = [];
  group.traverse((obj) => {
    if (obj !== group && obj.name) names.push(obj.name);
    if (!obj.isMesh || !obj.geometry || obj.material === sharedOutlineMaterial) return;
    let geo = null;
    try { geo = obj.geometry.clone(); } catch { geo = null; }
    if (!geo) return;
    geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld));
    const key = obj.material?.uuid || 'm';
    if (!buckets.has(key)) buckets.set(key, { mat: obj.material, geos: [] });
    buckets.get(key).geos.push(geo);
  });
  if (buckets.size === 0) return;
  const built = [];
  for (const { mat, geos } of buckets.values()) {
    let merged = null;
    try { merged = mergeGeometries(geos, false); } catch { merged = null; }
    if (!merged) {
      geos.forEach((g) => g.dispose?.());
      built.forEach((mesh) => mesh.geometry.dispose());
      return;
    }
    geos.forEach((g) => g.dispose?.());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    built.push(mesh);
  }
  const oldGeos = new Set();
  group.traverse((obj) => {
    if (obj.isMesh && obj.geometry) oldGeos.add(obj.geometry);
  });
  for (const child of [...group.children]) group.remove(child);
  for (const geo of oldGeos) geo.dispose?.();
  for (const mesh of built) group.add(withOutline(mesh, 1.04));
  for (const name of names) {
    if (!name || group.getObjectByName(name)) continue;
    const keep = new THREE.Object3D();
    keep.name = name;
    group.add(keep);
  }
}

/**
 * Build a stylized cartoon humanoid from a visual kit.
 * Ren Kai (visual.model === 'vrm') uses this mesh as the immediate placeholder.
 * js/realm-vrm-hero.js swaps in the VRM when it loads, or leaves this mesh in place
 * on a low-memory device, save-data, ?hero=mesh, or a failed download.
 * @returns {{ root, setAnim, animate, setFacing, dispose, height, kind, figure }}
 */
export function buildRealmCharacter(def = {}) {
  const v = def.visual || {};
  const skin = hex(v.skin, 0xe8b896);
  const outfit = hex(v.outfit, 0x0284c7);
  const pants = hex(v.pants, 0x334155);
  const boots = hex(v.boots, 0x1e293b);
  const hair = hex(v.hair, 0x1e293b);
  const accent = hex(v.accent, 0x38bdf8);
  const auraColor = hex(v.aura, 0x7dd3fc);
  const eyeColor = hex(v.eyeColor, 0x2563eb);
  const height = v.height || 1.7;
  const build = v.build || 'athletic';
  const figure = resolveFigure(v);
  const metrics = figureMetrics(figure, build);
  const buildScale = metrics.buildMul;

  const root = new THREE.Group();
  root.name = 'hero-fallback';
  root.userData.figure = figure;
  root.userData.fallbackMesh = true;

  const hips = new THREE.Group();
  hips.position.y = 0.92 * buildScale;
  root.add(hips);

  const hipMesh = withOutline(
    limb(
      new THREE.SphereGeometry(0.19 * buildScale * metrics.hip, 12, 10),
      mat(pants),
      'hips'
    ),
    1.04
  );
  hipMesh.scale.set(1.15, 0.55, 0.85);
  hipMesh.position.y = -0.02;
  hips.add(hipMesh);

  const torso = new THREE.Group();
  hips.add(torso);

  const waist = withOutline(
    limb(
      new THREE.CylinderGeometry(
        0.13 * buildScale * metrics.waist,
        0.17 * buildScale * metrics.hip,
        0.14 * buildScale,
        12
      ),
      mat(shade(outfit, 0.92)),
      'waist'
    ),
    1.04
  );
  waist.position.y = 0.08;
  torso.add(waist);

  // Chest high enough that the collar meets the neck (no floating-head gap)
  const chest = withOutline(
    limb(
      new THREE.CapsuleGeometry(metrics.chestR * buildScale, metrics.chestLen * buildScale, 6, 12),
      mat(outfit),
      'chest'
    ),
    1.04
  );
  chest.position.y = 0.28 * buildScale;
  chest.scale.set(metrics.shoulder, 1, 0.88);
  torso.add(chest);

  const chestTopY = chest.position.y
    + (metrics.chestLen * 0.5 + metrics.chestR) * buildScale * 0.88;
  const collarRing = withOutline(
    limb(
      new THREE.TorusGeometry(0.085 * buildScale * metrics.neck, 0.015 * buildScale, 6, 18),
      mat(shade(outfit, 0.78)),
      'collar_ring'
    ),
    1.04
  );
  collarRing.rotation.x = Math.PI / 2;
  // Slightly below chest crown to reduce z-fight sparkle against the neck base
  collarRing.position.y = chestTopY - 0.008 * buildScale;
  collarRing.renderOrder = 1;
  torso.add(collarRing);

  [-1, 1].forEach((side) => {
    const pad = withOutline(
      limb(
        new THREE.SphereGeometry(0.075 * buildScale, 10, 8),
        mat(shade(outfit, 0.95)),
        side < 0 ? 'shoulder_l' : 'shoulder_r'
      ),
      1.05
    );
    pad.scale.set(1.1, 0.65, 0.9);
    pad.position.set(
      side * 0.19 * buildScale * metrics.shoulder,
      chestTopY - 0.05 * buildScale,
      0
    );
    torso.add(pad);
  });

  const outfitStyle = String(v.outfitStyle || v.kit || 'default').toLowerCase();
  const features = v.features && typeof v.features === 'object' ? v.features : {};
  const undershirt = hex(v.undershirt, shade(outfit, 0.65));
  const gloves = hex(v.gloves, 0xf8fafc);
  const cape = hex(v.cape, 0xf8fafc);
  const useDefaultClothes = !outfitStyle || outfitStyle === 'default';

  if (useDefaultClothes) {
    if (figure === 'feminine') {
      const bust = withOutline(
        limb(
          new THREE.SphereGeometry(0.1 * buildScale, 10, 8),
          mat(shade(outfit, 1.05)),
          'bust'
        ),
        1.04
      );
      bust.scale.set(1.5, 0.65, 0.8);
      bust.position.set(0, 0.3 * buildScale, 0.07 * buildScale);
      torso.add(bust);

      const skirt = withOutline(
        limb(
          new THREE.CylinderGeometry(0.15 * buildScale, 0.26 * buildScale, 0.26 * buildScale, 12),
          mat(shade(outfit, 0.88)),
          'skirt'
        ),
        1.03
      );
      skirt.position.y = -0.02;
      hips.add(skirt);
    } else {
      const vest = withOutline(
        limb(
          new THREE.BoxGeometry(0.26 * buildScale * metrics.shoulder, 0.24 * buildScale, 0.07 * buildScale),
          mat(shade(outfit, 0.78)),
          'vest'
        ),
        1.04
      );
      vest.position.set(0, 0.28 * buildScale, 0.1 * buildScale);
      torso.add(vest);
    }

    const belt = withOutline(
      limb(
        new THREE.TorusGeometry(0.18 * buildScale * metrics.waist, 0.028, 6, 16),
        mat(accent),
        'belt'
      ),
      1.05
    );
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.02;
    torso.add(belt);
  }

  const kitCtx = {
    style: outfitStyle,
    torso,
    hips,
    chest,
    chestTopY,
    head: null,
    outfit,
    pants,
    accent,
    undershirt,
    gloves,
    cape,
    boots,
    skin,
    buildScale,
    metrics,
    figure,
    wristbandColor: null
  };
  if (!useDefaultClothes) applyOutfitKit(kitCtx);

  // Head above collar; neck column overlaps collar so it never floats
  const head = new THREE.Group();
  head.position.y = 0.8 * buildScale;
  torso.add(head);
  kitCtx.head = head;

  const neckLen = 0.16 * buildScale;
  const neck = withOutline(
    limb(
      new THREE.CylinderGeometry(
        0.078 * buildScale * metrics.neck,
        0.1 * buildScale * metrics.neck,
        neckLen,
        14
      ),
      mat(skin),
      'neck'
    ),
    1.05
  );
  neck.position.y = -0.215 * buildScale;
  head.add(neck);
  // Soft base so the neck doesn't show a flat cut above the shirt
  const neckBase = withOutline(
    limb(
      new THREE.SphereGeometry(0.095 * buildScale * metrics.neck, 12, 10),
      mat(skin),
      'neck_base'
    ),
    1.04
  );
  neckBase.scale.set(1, 0.55, 1);
  neckBase.position.y = neck.position.y - neckLen * 0.42;
  head.add(neckBase);

  const skull = withOutline(
    limb(
      new THREE.SphereGeometry(0.195 * buildScale * metrics.head, 18, 14),
      mat(skin),
      'skull'
    ),
    1.04
  );
  if (figure === 'feminine') skull.scale.set(0.98, 1.04, 0.98);
  else skull.scale.set(1.02, 1.0, 1.03);
  head.add(skull);
  buildFace(head, { skin, eyeColor, figure, buildScale, metrics, glam: !!features.glam });

  const hairStyle = (v.hairStyle && HAIR_BUILDERS[v.hairStyle])
    ? v.hairStyle
    : (figure === 'feminine' ? 'long' : 'short');
  const hairMesh = HAIR_BUILDERS[hairStyle](hair, figure);
  hairMesh.name = 'hair';
  mergeStaticGroup(hairMesh);
  // Crown placement — do not bury the face
  hairMesh.position.y = 0.02 * buildScale;
  hairMesh.scale.setScalar(buildScale * metrics.head);
  head.add(hairMesh);
  applyHeadFeatures(head, features, { skin, accent, buildScale });

  const isAndroid18 = outfitStyle === 'android' || outfitStyle === 'android18';
  const sleeveColor = outfitStyle === 'saiyan_armor' ? hex(v.bodysuit, outfit)
    : isAndroid18 ? outfit
      : outfitStyle === 'frieza' ? skin
        : outfit;
  const fistColor = kitCtx.wristbandColor
    || (outfitStyle === 'gi' || outfitStyle === 'saiyan_armor' ? gloves : accent);
  // Android 18 is sleeveless — bare arms; Goku/Vegeta keep long sleeves
  const longSleeve = outfitStyle === 'gi' || outfitStyle === 'saiyan_armor';
  const bareArms = isAndroid18;

  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(
      side * 0.28 * buildScale * metrics.armSpread * metrics.shoulder,
      0.42 * buildScale,
      0
    );
    torso.add(arm);
    const upper = new THREE.Group();
    arm.add(upper);
    if (!bareArms) {
      const sleeve = withOutline(
        limb(
          new THREE.CapsuleGeometry(
            0.07 * buildScale * metrics.limbThin,
            (longSleeve ? 0.2 : 0.12) * buildScale,
            4,
            8
          ),
          mat(shade(sleeveColor, 0.95)),
          'sleeve'
        ),
        1.05
      );
      sleeve.position.y = (longSleeve ? -0.12 : -0.07) * buildScale;
      upper.add(sleeve);
    }
    const upperMesh = withOutline(
      limb(
        new THREE.CapsuleGeometry(0.06 * buildScale * metrics.limbThin, 0.22 * buildScale, 4, 8),
        mat(skin),
        'upper'
      ),
      1.05
    );
    upperMesh.position.y = -0.18 * buildScale;
    if (!longSleeve || bareArms) upper.add(upperMesh);
    const forearm = new THREE.Group();
    forearm.position.y = -0.3 * buildScale;
    upper.add(forearm);
    const foreMat = outfitStyle === 'saiyan_armor' || outfitStyle === 'gi'
      ? mat(gloves)
      : mat(skin);
    const foreMesh = withOutline(
      limb(
        new THREE.CapsuleGeometry(0.05 * buildScale * metrics.limbThin, 0.2 * buildScale, 4, 8),
        foreMat,
        'fore'
      ),
      1.05
    );
    foreMesh.position.y = -0.12 * buildScale;
    forearm.add(foreMesh);
    if (outfitStyle === 'gi' || outfitStyle === 'saiyan_armor') {
      const band = withOutline(
        limb(new THREE.TorusGeometry(0.055 * buildScale, 0.018 * buildScale, 6, 12), mat(gloves), 'wristband'),
        1.05
      );
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.02 * buildScale;
      forearm.add(band);
    }
    const handColor = bareArms ? skin : fistColor;
    const fist = withOutline(
      limb(
        new THREE.SphereGeometry(0.06 * buildScale, 10, 8),
        mat(handColor),
        'fist'
      ),
      1.06
    );
    fist.position.y = -0.26 * buildScale;
    forearm.add(fist);
    return { arm, upper, forearm, fist };
  }

  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.13 * buildScale * metrics.legSpread, 0, 0);
    hips.add(leg);
    const thigh = new THREE.Group();
    leg.add(thigh);
    const thighMesh = withOutline(
      limb(
        new THREE.CapsuleGeometry(
          (figure === 'feminine' ? 0.095 : 0.11) * buildScale * metrics.limbThin,
          0.34 * buildScale,
          4,
          10
        ),
        mat(pants),
        'thigh'
      ),
      1.04
    );
    thighMesh.position.y = -0.22 * buildScale;
    thigh.add(thighMesh);
    const shin = new THREE.Group();
    shin.position.y = -0.44 * buildScale;
    thigh.add(shin);
    const shinMesh = withOutline(
      limb(
        new THREE.CapsuleGeometry(0.08 * buildScale * metrics.limbThin, 0.3 * buildScale, 4, 10),
        mat(pants),
        'shin'
      ),
      1.04
    );
    shinMesh.position.y = -0.18 * buildScale;
    shin.add(shinMesh);
    const foot = withOutline(
      limb(
        new THREE.BoxGeometry(
          (figure === 'feminine' ? 0.12 : 0.15) * buildScale,
          0.075 * buildScale,
          (figure === 'feminine' ? 0.24 : 0.28) * buildScale
        ),
        mat(boots),
        'foot'
      ),
      1.05
    );
    foot.position.set(0, -0.36 * buildScale, 0.05 * buildScale);
    shin.add(foot);
    return { leg, thigh, shin, foot };
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(0.7 * buildScale, 16, 12),
    new THREE.MeshBasicMaterial({
      color: auraColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  aura.scale.set(1.1, 1.6, 1.1);
  aura.position.y = 1.0 * buildScale;
  root.add(aura);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42 * buildScale, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);

  root.scale.setScalar(height / 1.7);

  let facing = 1;
  let anim = 'idle';
  let animT = 0;
  let attackT = 0;
  let localStride = 0;

  function setFacing(dir) {
    facing = dir >= 0 ? 1 : -1;
    root.rotation.y = facing >= 0 ? 0 : Math.PI;
  }

  function setAnim(name) {
    if (anim !== name) {
      anim = name;
      animT = 0;
      if (name === 'punch' || name === 'kick' || name === 'special' || name === 'dash') {
        attackT = 0;
      }
    }
  }

  function resetPose() {
    hips.rotation.set(0, 0, 0);
    hips.position.y = 0.92 * buildScale;
    torso.rotation.set(0, 0, 0);
    torso.position.y = 0;
    head.rotation.set(0, 0, 0);
    leftArm.arm.rotation.set(0, 0, 0.12);
    rightArm.arm.rotation.set(0, 0, -0.12);
    leftArm.upper.rotation.set(0, 0, 0);
    rightArm.upper.rotation.set(0, 0, 0);
    leftArm.forearm.rotation.set(0, 0, 0);
    rightArm.forearm.rotation.set(0, 0, 0);
    leftLeg.leg.rotation.set(0, 0, 0);
    rightLeg.leg.rotation.set(0, 0, 0);
    leftLeg.thigh.rotation.set(0, 0, 0);
    rightLeg.thigh.rotation.set(0, 0, 0);
    leftLeg.shin.rotation.set(0, 0, 0);
    rightLeg.shin.rotation.set(0, 0, 0);
    leftLeg.foot.rotation.set(0, 0, 0);
    rightLeg.foot.rotation.set(0, 0, 0);
  }

  function animate(dt, state = {}) {
    animT += dt;
    attackT += dt;
    resetPose();

    const moving = !!state.moving;
    const sprint = !!state.sprint;
    const speed = state.moveSpeed || (moving ? (sprint ? 1 : 0.55) : 0);
    const airborne = !!state.airborne;
    const guarding = !!state.guarding || anim === 'guard';

    let pose = anim;
    const flying = !!state.flying || anim === 'fly';
    if (!['punch', 'kick', 'special', 'dash', 'hit', 'victory'].includes(anim)) {
      if (flying) pose = 'fly';
      else if (airborne) pose = 'jump';
      else if (guarding) pose = 'guard';
      else if (sprint && moving && speed > 0.15) pose = 'run';
      else if (speed > 0.85) pose = 'run';
      else if (moving || speed > 0.05) pose = 'walk';
      else pose = 'idle';
    }

    if (pose === 'idle') {
      const breath = Math.sin(animT * 2.2) * 0.03;
      torso.position.y = breath;
      leftArm.upper.rotation.x = Math.sin(animT * 1.5) * 0.05;
      rightArm.upper.rotation.x = Math.sin(animT * 1.5 + 1) * 0.05;
      aura.material.opacity *= 0.9;
    }

    if (pose === 'walk' || pose === 'run') {
      const isRun = pose === 'run';
      if (typeof state.stridePhase === 'number') {
        localStride = state.stridePhase;
      } else {
        const horiz = state.horizSpeed || speed * (isRun ? 16 : 7.5);
        localStride += Math.max(0.4, horiz) * dt * (isRun ? 1.6 : 1.2);
      }
      const phase = localStride * (isRun ? 2.4 : 2.0);
      const amp = isRun ? 1.15 : 0.85;
      const leftSwing = Math.sin(phase) * amp;
      const rightSwing = -leftSwing;

      leftLeg.leg.rotation.x = leftSwing * 0.55;
      rightLeg.leg.rotation.x = rightSwing * 0.55;
      leftLeg.thigh.rotation.x = leftSwing * 0.7;
      rightLeg.thigh.rotation.x = rightSwing * 0.7;
      leftLeg.shin.rotation.x = 0.15 + Math.max(0, -leftSwing) * (isRun ? 1.25 : 1.05);
      rightLeg.shin.rotation.x = 0.15 + Math.max(0, -rightSwing) * (isRun ? 1.25 : 1.05);
      leftLeg.foot.rotation.x = Math.sin(phase + 0.55) * (isRun ? 0.45 : 0.3);
      rightLeg.foot.rotation.x = Math.sin(phase + Math.PI + 0.55) * (isRun ? 0.45 : 0.3);
      leftLeg.leg.rotation.y = Math.sin(phase) * 0.08;
      rightLeg.leg.rotation.y = Math.sin(phase + Math.PI) * 0.08;

      leftArm.upper.rotation.x = -leftSwing * (isRun ? 1.15 : 0.95);
      rightArm.upper.rotation.x = -rightSwing * (isRun ? 1.15 : 0.95);
      leftArm.forearm.rotation.x = 0.2 + Math.max(0, leftSwing) * 0.45;
      rightArm.forearm.rotation.x = 0.2 + Math.max(0, rightSwing) * 0.45;

      hips.rotation.y = Math.sin(phase) * (isRun ? 0.18 : 0.12);
      hips.rotation.z = Math.sin(phase) * 0.06;
      torso.rotation.y = -hips.rotation.y * 0.7;
      torso.rotation.z = Math.sin(phase) * (isRun ? 0.09 : 0.055);
      torso.rotation.x = isRun ? 0.22 : 0.08;
      head.rotation.y = -torso.rotation.y * 0.55;
      const bob = Math.abs(Math.sin(phase)) * (isRun ? 0.11 : 0.06);
      hips.position.y = 0.92 * buildScale + bob;
      aura.material.opacity = isRun ? 0.16 : 0.07;
    }

    if (pose === 'fly') {
      leftLeg.thigh.rotation.x = -0.25;
      rightLeg.thigh.rotation.x = 0.15;
      leftLeg.shin.rotation.x = 0.45;
      rightLeg.shin.rotation.x = 0.25;
      leftArm.upper.rotation.set(-0.2, 0, 1.1);
      rightArm.upper.rotation.set(-0.2, 0, -1.1);
      torso.rotation.x = 0.35;
      hips.rotation.x = 0.15;
      aura.material.opacity = 0.28 + Math.sin(animT * 8) * 0.08;
      aura.scale.setScalar(1.15 + Math.sin(animT * 5) * 0.08);
      shadow.material.opacity = 0.08;
      shadow.scale.setScalar(0.4);
    } else if (pose === 'jump') {
      leftLeg.thigh.rotation.x = -0.5;
      rightLeg.thigh.rotation.x = -0.35;
      leftLeg.shin.rotation.x = 0.7;
      rightLeg.shin.rotation.x = 0.55;
      leftArm.upper.rotation.x = -0.6;
      rightArm.upper.rotation.x = -0.4;
      torso.rotation.x = 0.1;
      shadow.material.opacity = 0.12;
      shadow.scale.setScalar(0.55);
    } else {
      shadow.material.opacity = 0.28;
      shadow.scale.setScalar(1);
      aura.scale.set(1.1, 1.6, 1.1);
    }

    if (pose === 'guard') {
      leftArm.upper.rotation.set(-1.1, 0.4, 0.5);
      rightArm.upper.rotation.set(-1.1, -0.4, -0.5);
      leftArm.forearm.rotation.x = -1.2;
      rightArm.forearm.rotation.x = -1.2;
      torso.rotation.x = 0.15;
      aura.material.color.setHex(0xeab308);
      aura.material.opacity = 0.22;
    }

    if (pose === 'punch') {
      const t = Math.min(1, attackT / 0.28);
      const strike = t < 0.5 ? t * 2 : (1 - t) * 2;
      rightArm.upper.rotation.set(-1.7 * strike, -0.35, -0.55);
      rightArm.forearm.rotation.x = -0.7 * strike;
      torso.rotation.y = 0.55 * strike * facing;
      hips.rotation.y = 0.2 * strike * facing;
      leftArm.upper.rotation.x = 0.3;
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
      aura.material.color.setHex(0xff8a4c);
      aura.material.opacity = 0.28 * strike;
    }

    if (pose === 'kick') {
      const t = Math.min(1, attackT / 0.36);
      const strike = t < 0.45 ? t / 0.45 : (1 - t) / 0.55;
      rightLeg.thigh.rotation.x = -1.35 * strike;
      rightLeg.shin.rotation.x = 0.4 * strike;
      torso.rotation.z = -0.15 * strike;
      leftArm.upper.rotation.x = 0.4;
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
      aura.material.color.setHex(auraColor);
      aura.material.opacity = 0.25 * strike;
    }

    if (pose === 'dash') {
      const t = Math.min(1, attackT / 0.3);
      torso.rotation.x = 0.35;
      leftArm.upper.rotation.x = -1.2;
      rightArm.upper.rotation.x = -1.0;
      leftLeg.thigh.rotation.x = -0.4;
      rightLeg.thigh.rotation.x = 0.5;
      if (t >= 1) setAnim(moving ? 'run' : 'idle');
      aura.material.opacity = 0.35;
    }

    if (pose === 'special') {
      const t = Math.min(1, attackT / 0.55);
      const charge = Math.sin(t * Math.PI);
      bothArmsRaise(charge);
      aura.material.color.setHex(auraColor);
      aura.material.opacity = 0.2 + charge * 0.35;
      aura.scale.setScalar(1 + charge * 0.25);
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
    }

    if (pose === 'hit') {
      const t = Math.min(1, attackT / 0.35);
      torso.rotation.x = -0.25;
      head.rotation.x = 0.2;
      leftArm.upper.rotation.x = 0.5;
      rightArm.upper.rotation.x = 0.5;
      if (t >= 1) setAnim('idle');
    }

    if (pose === 'victory') {
      leftArm.upper.rotation.set(-2.2, 0, 0.3);
      rightArm.upper.rotation.set(-2.2, 0, -0.3);
      hips.position.y = 0.92 * buildScale + Math.sin(animT * 4) * 0.03;
      aura.material.opacity = 0.3;
    }

    function bothArmsRaise(amount) {
      leftArm.upper.rotation.set(-1.6 * amount, 0.2, 0.4);
      rightArm.upper.rotation.set(-1.6 * amount, -0.2, -0.4);
      leftArm.forearm.rotation.x = -0.3;
      rightArm.forearm.rotation.x = -0.3;
    }
  }

  function dispose() {
    const seen = new Set();
    root.traverse((obj) => {
      if (obj.geometry && !seen.has(obj.geometry.uuid)) {
        seen.add(obj.geometry.uuid);
        obj.geometry.dispose();
      }
    });
  }

  setFacing(1);
  root.traverse((obj) => {
    obj.userData.fallbackMesh = true;
  });

  return {
    root,
    bones: { hips, torso, head, leftArm, rightArm, leftLeg, rightLeg, aura },
    setFacing,
    setAnim,
    animate,
    dispose,
    height,
    kind: 'realm',
    figure,
    get anim() { return anim; }
  };
}
