// Procedural Realm Quest characters — polished male/female kits + pose animation.
// Intentionally independent from Arena Clash / VRM so both can merge later.
import * as THREE from './vendor/three/three.module.min.js';

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.62,
    metalness: opts.metalness ?? 0.06,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0
  });
}

function limb(geo, material, name) {
  const mesh = new THREE.Mesh(geo, material);
  mesh.name = name;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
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
  // Infer from hair when older presets omit figure
  if (['long', 'bun', 'ponytail', 'bob', 'wavy'].includes(v.hairStyle)) return 'feminine';
  return 'masculine';
}

const HAIR_BUILDERS = {
  short(color, figure) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.78 });
    const dark = mat(shade(color, 0.72), { roughness: 0.82 });
    const cap = limb(new THREE.SphereGeometry(0.23, 16, 12), m, 'hair_cap');
    cap.scale.set(1.02, 0.78, 1.08);
    cap.position.y = 0.05;
    g.add(cap);
    // Neat fringe
    const fringe = limb(new THREE.BoxGeometry(0.34, 0.08, 0.12), m, 'fringe');
    fringe.position.set(0, 0.06, 0.16);
    fringe.rotation.x = -0.35;
    g.add(fringe);
    if (figure === 'masculine') {
      const side = limb(new THREE.BoxGeometry(0.08, 0.14, 0.18), dark, 'sideburn');
      [[-0.18, -0.02, 0.05], [0.18, -0.02, 0.05]].forEach(([x, y, z], i) => {
        const s = side.clone();
        s.name = `sideburn_${i}`;
        s.position.set(x, y, z);
        g.add(s);
      });
    }
    return g;
  },
  undercut(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.75 });
    const top = limb(new THREE.SphereGeometry(0.2, 14, 10), m, 'hair_top');
    top.scale.set(0.95, 0.55, 1.05);
    top.position.set(0, 0.1, 0.02);
    g.add(top);
    const sweep = limb(new THREE.BoxGeometry(0.28, 0.1, 0.22), m, 'sweep');
    sweep.position.set(0.04, 0.12, 0.08);
    sweep.rotation.set(-0.4, 0.15, 0.2);
    g.add(sweep);
    return g;
  },
  spiky(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    g.add(limb(new THREE.SphereGeometry(0.2, 12, 10), m, 'hair_base'));
    for (let i = 0; i < 7; i++) {
      const spike = limb(new THREE.ConeGeometry(0.055, 0.26, 6), m, `spike_${i}`);
      const a = (i / 7) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.11, 0.16 + (i % 2) * 0.04, Math.sin(a) * 0.1);
      spike.rotation.z = Math.cos(a) * 0.55;
      spike.rotation.x = -0.55;
      g.add(spike);
    }
    return g;
  },
  long(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    const soft = mat(shade(color, 1.08), { roughness: 0.86 });
    const top = limb(new THREE.SphereGeometry(0.235, 16, 12), m, 'hair_top');
    top.scale.set(1.05, 0.85, 1.1);
    top.position.y = 0.04;
    g.add(top);
    const curtain = limb(new THREE.CapsuleGeometry(0.13, 0.42, 6, 10), soft, 'curtain');
    curtain.position.set(0, -0.18, -0.1);
    curtain.scale.set(1.35, 1, 0.75);
    g.add(curtain);
    [[-0.14, -0.12, 0.1], [0.14, -0.12, 0.1]].forEach(([x, y, z], i) => {
      const lock = limb(new THREE.CapsuleGeometry(0.045, 0.28, 4, 8), m, `front_lock_${i}`);
      lock.position.set(x, y, z);
      lock.rotation.x = 0.25;
      g.add(lock);
    });
    return g;
  },
  wavy(color) {
    const g = HAIR_BUILDERS.long(color);
    const m = mat(color, { roughness: 0.84 });
    for (let i = 0; i < 4; i++) {
      const wave = limb(new THREE.SphereGeometry(0.07, 10, 8), m, `wave_${i}`);
      wave.position.set((i % 2 ? 1 : -1) * 0.16, -0.22 - i * 0.05, -0.12);
      g.add(wave);
    }
    return g;
  },
  ponytail(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    const top = limb(new THREE.SphereGeometry(0.22, 14, 12), m, 'hair_top');
    top.scale.set(1.05, 0.8, 1.05);
    top.position.y = 0.04;
    g.add(top);
    const fringe = limb(new THREE.BoxGeometry(0.3, 0.07, 0.1), m, 'fringe');
    fringe.position.set(0, 0.04, 0.17);
    fringe.rotation.x = -0.4;
    g.add(fringe);
    const tie = limb(new THREE.SphereGeometry(0.06, 10, 8), mat(shade(color, 0.65)), 'tie');
    tie.position.set(0, 0.08, -0.16);
    g.add(tie);
    const tail = limb(new THREE.CapsuleGeometry(0.07, 0.4, 5, 8), m, 'tail');
    tail.position.set(0, -0.14, -0.2);
    tail.rotation.x = 0.55;
    g.add(tail);
    return g;
  },
  bun(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    const top = limb(new THREE.SphereGeometry(0.215, 14, 12), m, 'hair_top');
    top.scale.set(1.05, 0.78, 1.05);
    top.position.y = 0.03;
    g.add(top);
    const bun = limb(new THREE.SphereGeometry(0.11, 12, 10), m, 'bun');
    bun.position.set(0, 0.18, -0.1);
    g.add(bun);
    const stick = limb(new THREE.CylinderGeometry(0.015, 0.015, 0.22, 6), mat(0xf8fafc, { metalness: 0.4 }), 'hair_stick');
    stick.position.copy(bun.position);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = 0.4;
    g.add(stick);
    return g;
  },
  bob(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    const bowl = limb(new THREE.SphereGeometry(0.24, 16, 12), m, 'bob');
    bowl.scale.set(1.08, 0.95, 1.1);
    bowl.position.y = -0.02;
    g.add(bowl);
    const fringe = limb(new THREE.BoxGeometry(0.32, 0.08, 0.1), m, 'fringe');
    fringe.position.set(0, 0.05, 0.17);
    fringe.rotation.x = -0.25;
    g.add(fringe);
    return g;
  },
  bald() {
    return new THREE.Group();
  }
};

function figureMetrics(figure, build) {
  const base = figure === 'feminine'
    ? {
      shoulder: 0.86,
      chestR: 0.19,
      chestLen: 0.34,
      waist: 0.78,
      hip: 1.18,
      legSpread: 1.12,
      armSpread: 0.9,
      head: 0.96,
      jaw: 0.9,
      neck: 0.85,
      limbThin: 0.9
    }
    : {
      shoulder: 1.12,
      chestR: 0.24,
      chestLen: 0.4,
      waist: 1.0,
      hip: 0.92,
      legSpread: 0.95,
      armSpread: 1.08,
      head: 1.02,
      jaw: 1.12,
      neck: 1.1,
      limbThin: 1.05
    };

  const buildMul = build === 'compact' ? 0.92
    : build === 'tall' ? 1.08
      : build === 'bulky' ? 1.14
        : 1;
  return { ...base, buildMul };
}

function buildFace(head, {
  skin, eyeColor, figure, buildScale, metrics
}) {
  const skinMat = mat(skin, { roughness: 0.55 });
  const blushMat = mat(shade(skin, 1.05), { roughness: 0.7 });

  // Soft jaw / cheek difference
  const jaw = limb(
    new THREE.SphereGeometry(0.16 * buildScale * metrics.jaw, 12, 10),
    skinMat,
    'jaw'
  );
  jaw.scale.set(1.05, figure === 'feminine' ? 0.72 : 0.85, 0.9);
  jaw.position.set(0, figure === 'feminine' ? -0.06 : -0.08, 0.02);
  head.add(jaw);

  const neck = limb(
    new THREE.CylinderGeometry(
      0.07 * buildScale * metrics.neck,
      0.09 * buildScale * metrics.neck,
      0.12 * buildScale,
      10
    ),
    skinMat,
    'neck'
  );
  neck.position.y = -0.2 * buildScale;
  head.add(neck);

  // Ears
  [-1, 1].forEach((side) => {
    const ear = limb(new THREE.SphereGeometry(0.045 * buildScale, 8, 6), skinMat, side < 0 ? 'ear_l' : 'ear_r');
    ear.scale.set(0.55, 1.1, 0.7);
    ear.position.set(side * 0.19 * buildScale * metrics.head, 0, 0);
    head.add(ear);
  });

  // Brows
  const browMat = mat(shade(skin, 0.55), { roughness: 0.85 });
  [-1, 1].forEach((side) => {
    const brow = limb(new THREE.BoxGeometry(0.09 * buildScale, 0.018 * buildScale, 0.03 * buildScale), browMat, `brow_${side}`);
    brow.position.set(side * 0.075 * buildScale, 0.07 * buildScale, 0.16 * buildScale);
    brow.rotation.z = side * (figure === 'feminine' ? 0.18 : 0.05);
    head.add(brow);
  });

  // Eyes: sclera + iris + highlight
  const sclera = mat(0xf8fafc, { roughness: 0.35 });
  const iris = mat(eyeColor, { roughness: 0.28, metalness: 0.1 });
  const pupil = mat(0x0f172a, { roughness: 0.4 });
  const shine = mat(0xffffff, { roughness: 0.2 });
  [-1, 1].forEach((side, i) => {
    const eye = new THREE.Group();
    eye.name = `eye_${i}`;
    eye.position.set(side * 0.07 * buildScale, 0.025 * buildScale, 0.17 * buildScale);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.038 * buildScale, 10, 8), sclera);
    white.scale.set(1, figure === 'feminine' ? 1.15 : 1.05, 0.55);
    eye.add(white);
    const ir = new THREE.Mesh(new THREE.SphereGeometry(0.022 * buildScale, 10, 8), iris);
    ir.position.z = 0.012 * buildScale;
    eye.add(ir);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.01 * buildScale, 8, 6), pupil);
    pu.position.z = 0.02 * buildScale;
    eye.add(pu);
    const hi = new THREE.Mesh(new THREE.SphereGeometry(0.006 * buildScale, 6, 6), shine);
    hi.position.set(0.008 * buildScale, 0.008 * buildScale, 0.026 * buildScale);
    eye.add(hi);
    if (figure === 'feminine') {
      const lash = limb(new THREE.BoxGeometry(0.07 * buildScale, 0.01 * buildScale, 0.02 * buildScale), mat(0x1e293b), 'lash');
      lash.position.set(0, 0.03 * buildScale, 0.01 * buildScale);
      eye.add(lash);
    }
    head.add(eye);
  });

  // Nose
  const nose = limb(
    new THREE.ConeGeometry(0.025 * buildScale, 0.07 * buildScale, 6),
    mat(shade(skin, 0.92), { roughness: 0.55 }),
    'nose'
  );
  nose.rotation.x = Math.PI;
  nose.position.set(0, -0.01 * buildScale, 0.19 * buildScale);
  head.add(nose);

  // Lips
  const lipColor = figure === 'feminine' ? shade(0xe11d48, 1.1) : shade(skin, 0.82);
  const lips = limb(
    new THREE.SphereGeometry(0.035 * buildScale, 10, 8),
    mat(lipColor, { roughness: 0.45 }),
    'lips'
  );
  lips.scale.set(1.3, figure === 'feminine' ? 0.45 : 0.35, 0.7);
  lips.position.set(0, -0.08 * buildScale, 0.16 * buildScale);
  head.add(lips);

  if (figure === 'feminine') {
    [-1, 1].forEach((side) => {
      const blush = new THREE.Mesh(
        new THREE.CircleGeometry(0.035 * buildScale, 10),
        new THREE.MeshBasicMaterial({ color: 0xf9a8d4, transparent: true, opacity: 0.28, depthWrite: false })
      );
      blush.position.set(side * 0.11 * buildScale, -0.02 * buildScale, 0.175 * buildScale);
      head.add(blush);
    });
  }

  // Soft cheek plates for femininity / stronger cheeks for masculinity
  [-1, 1].forEach((side) => {
    const cheek = limb(
      new THREE.SphereGeometry(0.05 * buildScale, 8, 6),
      blushMat,
      `cheek_${side}`
    );
    cheek.scale.set(0.8, 0.7, 0.5);
    cheek.position.set(side * 0.12 * buildScale, -0.02 * buildScale, 0.1 * buildScale);
    head.add(cheek);
  });
}

/**
 * Build a stylized humanoid from a visual kit.
 * @returns {{ root, setAnim, animate, setFacing, dispose, height, kind }}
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
  root.name = def.id || 'realm_char';
  root.userData.figure = figure;

  const hips = new THREE.Group();
  hips.position.y = 0.95 * buildScale;
  root.add(hips);

  // Hip volume — wider for feminine
  const hipMesh = limb(
    new THREE.SphereGeometry(0.2 * buildScale * metrics.hip, 12, 10),
    mat(pants, { roughness: 0.85 }),
    'hips'
  );
  hipMesh.scale.set(1.15, 0.55, 0.85);
  hipMesh.position.y = -0.02;
  hips.add(hipMesh);

  const torso = new THREE.Group();
  hips.add(torso);

  // Waist taper
  const waist = limb(
    new THREE.CylinderGeometry(
      0.14 * buildScale * metrics.waist,
      0.18 * buildScale * metrics.hip,
      0.16 * buildScale,
      12
    ),
    mat(shade(outfit, 0.9), { roughness: 0.7 }),
    'waist'
  );
  waist.position.y = 0.08;
  torso.add(waist);

  const chest = limb(
    new THREE.CapsuleGeometry(metrics.chestR * buildScale, metrics.chestLen * buildScale, 6, 12),
    mat(outfit, { roughness: 0.58, metalness: 0.08 }),
    'chest'
  );
  chest.position.y = 0.3;
  chest.scale.set(metrics.shoulder, 1, 0.95);
  torso.add(chest);

  if (figure === 'feminine') {
    // Soft bust hint + sash
    const bust = limb(
      new THREE.SphereGeometry(0.11 * buildScale, 10, 8),
      mat(shade(outfit, 1.05), { roughness: 0.6 }),
      'bust'
    );
    bust.scale.set(1.55, 0.7, 0.85);
    bust.position.set(0, 0.34, 0.08 * buildScale);
    torso.add(bust);

    const skirt = limb(
      new THREE.CylinderGeometry(0.16 * buildScale, 0.28 * buildScale, 0.28 * buildScale, 12),
      mat(shade(outfit, 0.85), { roughness: 0.75 }),
      'skirt'
    );
    skirt.position.y = -0.02;
    hips.add(skirt);
  } else {
    // Collar / vest plate for masculine polish
    const collar = limb(
      new THREE.TorusGeometry(0.17 * buildScale, 0.03, 6, 14),
      mat(accent, { metalness: 0.25, roughness: 0.45 }),
      'collar'
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.48;
    torso.add(collar);

    const vest = limb(
      new THREE.BoxGeometry(0.28 * buildScale * metrics.shoulder, 0.28 * buildScale, 0.08 * buildScale),
      mat(shade(outfit, 0.75), { roughness: 0.55, metalness: 0.12 }),
      'vest'
    );
    vest.position.set(0, 0.32, 0.12 * buildScale);
    torso.add(vest);
  }

  const belt = limb(
    new THREE.TorusGeometry(0.2 * buildScale * metrics.waist, 0.03, 6, 16),
    mat(accent, { metalness: 0.35, roughness: 0.45 }),
    'belt'
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 0.02;
  torso.add(belt);

  const head = new THREE.Group();
  head.position.y = 0.62 * buildScale;
  torso.add(head);
  const skull = limb(
    new THREE.SphereGeometry(0.2 * buildScale * metrics.head, 16, 14),
    mat(skin, { roughness: 0.52 }),
    'skull'
  );
  if (figure === 'feminine') skull.scale.set(0.98, 1.02, 0.98);
  else skull.scale.set(1.02, 0.98, 1.04);
  head.add(skull);
  buildFace(head, { skin, eyeColor, figure, buildScale, metrics });

  const hairStyle = (v.hairStyle && HAIR_BUILDERS[v.hairStyle]) ? v.hairStyle : (figure === 'feminine' ? 'long' : 'short');
  const hairMesh = HAIR_BUILDERS[hairStyle](hair, figure);
  hairMesh.position.y = 0.08 * buildScale;
  hairMesh.scale.setScalar(buildScale * metrics.head);
  head.add(hairMesh);

  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3 * buildScale * metrics.armSpread * metrics.shoulder, 0.42 * buildScale, 0);
    torso.add(arm);
    const upper = new THREE.Group();
    arm.add(upper);
    const sleeve = limb(
      new THREE.CapsuleGeometry(0.075 * buildScale * metrics.limbThin, 0.14 * buildScale, 4, 8),
      mat(shade(outfit, 0.95)),
      'sleeve'
    );
    sleeve.position.y = -0.08 * buildScale;
    upper.add(sleeve);
    const upperMesh = limb(
      new THREE.CapsuleGeometry(0.065 * buildScale * metrics.limbThin, 0.24 * buildScale, 4, 8),
      mat(skin, { roughness: 0.55 }),
      'upper'
    );
    upperMesh.position.y = -0.18 * buildScale;
    upper.add(upperMesh);
    const forearm = new THREE.Group();
    forearm.position.y = -0.32 * buildScale;
    upper.add(forearm);
    const foreMesh = limb(
      new THREE.CapsuleGeometry(0.055 * buildScale * metrics.limbThin, 0.22 * buildScale, 4, 8),
      mat(skin, { roughness: 0.55 }),
      'fore'
    );
    foreMesh.position.y = -0.14 * buildScale;
    forearm.add(foreMesh);
    const fist = limb(
      new THREE.SphereGeometry(0.065 * buildScale, 10, 8),
      mat(accent, { metalness: 0.15 }),
      'fist'
    );
    fist.position.y = -0.28 * buildScale;
    forearm.add(fist);
    return { arm, upper, forearm, fist };
  }

  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14 * buildScale * metrics.legSpread, 0, 0);
    hips.add(leg);
    const thigh = new THREE.Group();
    leg.add(thigh);
    const thighMesh = limb(
      new THREE.CapsuleGeometry(
        (figure === 'feminine' ? 0.1 : 0.115) * buildScale * metrics.limbThin,
        0.36 * buildScale,
        4,
        10
      ),
      mat(pants, { roughness: 0.88 }),
      'thigh'
    );
    thighMesh.position.y = -0.24 * buildScale;
    thigh.add(thighMesh);
    const shin = new THREE.Group();
    shin.position.y = -0.46 * buildScale;
    thigh.add(shin);
    const shinMesh = limb(
      new THREE.CapsuleGeometry(0.085 * buildScale * metrics.limbThin, 0.32 * buildScale, 4, 10),
      mat(pants, { roughness: 0.9 }),
      'shin'
    );
    shinMesh.position.y = -0.2 * buildScale;
    shin.add(shinMesh);
    const foot = limb(
      new THREE.BoxGeometry(
        (figure === 'feminine' ? 0.13 : 0.16) * buildScale,
        0.08 * buildScale,
        (figure === 'feminine' ? 0.26 : 0.3) * buildScale
      ),
      mat(boots, { roughness: 0.7, metalness: 0.12 }),
      'foot'
    );
    foot.position.set(0, -0.38 * buildScale, 0.05 * buildScale);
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
    hips.position.y = 0.95 * buildScale;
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
      hips.position.y = 0.95 * buildScale + bob;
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
      rightArm.upper.rotation.set(-1.4 * strike, -0.2, -0.3);
      rightArm.forearm.rotation.x = -0.4 * strike;
      torso.rotation.y = 0.35 * strike * facing;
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
      hips.position.y = 0.95 * buildScale + Math.sin(animT * 4) * 0.03;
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
    root.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
        else obj.material.dispose();
      }
    });
  }

  setFacing(1);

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
