// Procedural Realm Quest characters — simple meshes, rich pose animation.
// Intentionally independent from Arena Clash / VRM so both can merge later.
import * as THREE from './vendor/three/three.module.min.js';

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.05,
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

const HAIR_BUILDERS = {
  short(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.85 });
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), m);
    cap.scale.set(1, 0.75, 1.05);
    cap.position.y = 0.06;
    g.add(cap);
    return g;
  },
  spiky(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), m));
    for (let i = 0; i < 6; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.28, 5), m);
      const a = (i / 6) * Math.PI * 2;
      spike.position.set(Math.cos(a) * 0.12, 0.18, Math.sin(a) * 0.1);
      spike.rotation.z = Math.cos(a) * 0.5;
      spike.rotation.x = -0.4;
      g.add(spike);
    }
    return g;
  },
  long(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.82 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), m);
    top.position.y = 0.04;
    g.add(top);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.35, 4, 8), m);
    tail.position.set(0, -0.12, -0.12);
    tail.rotation.x = 0.35;
    g.add(tail);
    return g;
  },
  bun(color) {
    const g = new THREE.Group();
    const m = mat(color, { roughness: 0.8 });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), m));
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), m);
    bun.position.set(0, 0.18, -0.08);
    g.add(bun);
    return g;
  },
  bald() {
    return new THREE.Group();
  }
};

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
  const height = v.height || 1.7;
  const build = v.build || 'athletic';

  const buildScale = build === 'compact' ? 0.9
    : build === 'tall' ? 1.08
      : build === 'bulky' ? 1.12
        : 1;

  const root = new THREE.Group();
  root.name = def.id || 'realm_char';

  const hips = new THREE.Group();
  hips.position.y = 0.95 * buildScale;
  root.add(hips);

  const torso = new THREE.Group();
  hips.add(torso);
  const chest = limb(
    new THREE.CapsuleGeometry(0.22 * buildScale, 0.38 * buildScale, 4, 10),
    mat(outfit),
    'chest'
  );
  chest.position.y = 0.28;
  torso.add(chest);

  const sash = limb(
    new THREE.TorusGeometry(0.24 * buildScale, 0.035, 6, 16),
    mat(accent),
    'sash'
  );
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.08;
  torso.add(sash);

  const head = new THREE.Group();
  head.position.y = 0.62 * buildScale;
  torso.add(head);
  const skull = limb(new THREE.SphereGeometry(0.2 * buildScale, 14, 12), mat(skin), 'skull');
  head.add(skull);
  const hairStyle = (v.hairStyle && HAIR_BUILDERS[v.hairStyle]) ? v.hairStyle : 'short';
  const hairMesh = HAIR_BUILDERS[hairStyle](hair);
  hairMesh.position.y = 0.08 * buildScale;
  hairMesh.scale.setScalar(buildScale);
  head.add(hairMesh);

  // Eyes
  const eyeMat = mat(hex(v.eyeColor, 0x0f172a), { roughness: 0.4 });
  [[-0.07, 0.02, 0.16], [0.07, 0.02, 0.16]].forEach(([x, y, z], i) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6), eyeMat);
    eye.position.set(x * buildScale, y, z * buildScale);
    eye.scale.set(1, 1.1, 0.6);
    eye.name = `eye_${i}`;
    head.add(eye);
  });

  function makeArm(side) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.3 * buildScale, 0.42 * buildScale, 0);
    torso.add(arm);
    const upper = new THREE.Group();
    arm.add(upper);
    const upperMesh = limb(
      new THREE.CapsuleGeometry(0.07 * buildScale, 0.26 * buildScale, 3, 8),
      mat(skin),
      'upper'
    );
    upperMesh.position.y = -0.16 * buildScale;
    upper.add(upperMesh);
    const forearm = new THREE.Group();
    forearm.position.y = -0.32 * buildScale;
    upper.add(forearm);
    const foreMesh = limb(
      new THREE.CapsuleGeometry(0.06 * buildScale, 0.24 * buildScale, 3, 8),
      mat(skin),
      'fore'
    );
    foreMesh.position.y = -0.14 * buildScale;
    forearm.add(foreMesh);
    const fist = limb(
      new THREE.SphereGeometry(0.07 * buildScale, 8, 6),
      mat(accent),
      'fist'
    );
    fist.position.y = -0.3 * buildScale;
    forearm.add(fist);
    return { arm, upper, forearm, fist };
  }

  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(side * 0.14 * buildScale, 0, 0);
    hips.add(leg);
    const thigh = new THREE.Group();
    leg.add(thigh);
    // Slightly thicker capsules so stride reads clearly from third-person
    const thighMesh = limb(
      new THREE.CapsuleGeometry(0.11 * buildScale, 0.36 * buildScale, 4, 10),
      mat(pants, { roughness: 0.88 }),
      'thigh'
    );
    thighMesh.position.y = -0.24 * buildScale;
    thigh.add(thighMesh);
    const shin = new THREE.Group();
    shin.position.y = -0.46 * buildScale;
    thigh.add(shin);
    const shinMesh = limb(
      new THREE.CapsuleGeometry(0.09 * buildScale, 0.34 * buildScale, 4, 10),
      mat(pants, { roughness: 0.9 }),
      'shin'
    );
    shinMesh.position.y = -0.2 * buildScale;
    shin.add(shinMesh);
    const foot = limb(
      new THREE.BoxGeometry(0.16 * buildScale, 0.09 * buildScale, 0.28 * buildScale),
      mat(boots, { roughness: 0.75, metalness: 0.08 }),
      'foot'
    );
    foot.position.set(0, -0.4 * buildScale, 0.05 * buildScale);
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
    // Face +Z as forward in explore; battles override via root.rotation.y externally if needed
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

    // Prefer explicit anim for attacks; locomotion otherwise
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
      // Distance-based gait (preferred) with time fallback — large hip swing so legs read clearly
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

      // Primary swing at the hip group (most visible)
      leftLeg.leg.rotation.x = leftSwing * 0.55;
      rightLeg.leg.rotation.x = rightSwing * 0.55;
      leftLeg.thigh.rotation.x = leftSwing * 0.7;
      rightLeg.thigh.rotation.x = rightSwing * 0.7;
      // Knee flex on rear swing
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
    get anim() { return anim; }
  };
}
