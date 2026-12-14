// Realm Quest VRM heroes. Files are built by scripts/build-realm-heroes.py.
// three-vrm is imported only when a hero actually loads, so node tests keep working.
import * as THREE from './vendor/three/three.module.min.js';

const VRM_URL = 'assets/realm/ren-kai.vrm';
const MODEL_HEIGHT = 1.64;
const AUTHORED = {
  hair: 0x2a2118,
  outfit: 0x0f766e,
  aura: 0x7dd3fc
};

let loaderPromise = null;
const bufferCache = new Map();

function hexOf(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value >>> 0;
  if (typeof value === 'string' && /^#?[0-9a-fA-F]{6}$/.test(value.trim())) {
    return parseInt(value.trim().replace('#', ''), 16);
  }
  return fallback;
}

function near(a, b) {
  const dr = ((a >> 16) & 255) - ((b >> 16) & 255);
  const dg = ((a >> 8) & 255) - ((b >> 8) & 255);
  const db = (a & 255) - (b & 255);
  return dr * dr + dg * dg + db * db < 30 * 30;
}

export function prefersProceduralHero(env) {
  const root = env || (typeof window !== 'undefined' ? window : globalThis);
  const params = new URLSearchParams(root.location?.search || '');
  if (params.get('hero') === 'mesh') return true;
  if (params.get('hero') === 'vrm') return false;
  const nav = root.navigator;
  if (nav?.connection?.saveData) return true;
  if (typeof nav?.deviceMemory === 'number' && nav.deviceMemory > 0 && nav.deviceMemory <= 2) return true;
  return false;
}

export function isVrmHero(def) {
  const visual = def?.visual;
  return !!(visual && (visual.model === 'vrm' || visual.vrm));
}

async function getLoader() {
  if (!loaderPromise) {
    loaderPromise = (async () => {
      const { GLTFLoader } = await import('./vendor/three/GLTFLoader.js');
      const { VRMLoaderPlugin } = await import('./vendor/three-vrm/three-vrm.module.min.js');
      const loader = new GLTFLoader();
      loader.register((parser) => new VRMLoaderPlugin(parser));
      return loader;
    })();
  }
  return loaderPromise;
}

function fetchBuffer(url) {
  if (!bufferCache.has(url)) {
    bufferCache.set(url, fetch(url).then((res) => {
      if (!res.ok) throw new Error(`VRM ${url} ${res.status}`);
      return res.arrayBuffer();
    }));
  }
  return bufferCache.get(url);
}

function matsOf(obj) {
  if (!obj?.material) return [];
  return Array.isArray(obj.material) ? obj.material : [obj.material];
}

function paintSolid(mat, color) {
  if (!mat?.color) return;
  if (mat.map) mat.map = null;
  if (mat.shadeMultiplyTexture) mat.shadeMultiplyTexture = null;
  mat.color.setHex(color);
  if (mat.shadeColorFactor?.setHex) mat.shadeColorFactor.setHex(color).multiplyScalar(0.62);
  mat.needsUpdate = true;
}

function applyPalette(vrm, visual) {
  const hair = hexOf(visual.hair, AUTHORED.hair);
  const outfit = hexOf(visual.outfit, AUTHORED.outfit);
  const customHair = !near(hair, AUTHORED.hair);
  const customOutfit = !near(outfit, AUTHORED.outfit);
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const name = `${obj.name || ''} ${matsOf(obj).map((m) => m.name || '').join(' ')}`.toLowerCase();
    for (const mat of matsOf(obj)) {
      if (customHair && /hair|spike|scalp/.test(name)) paintSolid(mat, hair);
      else if (customOutfit && /gi|jacket|skirt|belt/.test(name) && !/wrap|boot|emblem/.test(name)) {
        paintSolid(mat, outfit);
      }
      if (!mat.userData.baseColor && mat.color?.clone) mat.userData.baseColor = mat.color.clone();
    }
  });
}

function tintHair(vrm, amount, gold) {
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const name = `${obj.name || ''}`.toLowerCase();
    if (!/hair|spike|scalp/.test(name)) return;
    for (const mat of matsOf(obj)) {
      if (!mat.color || !mat.userData.baseColor) continue;
      mat.color.copy(mat.userData.baseColor).lerp(gold, amount);
      if (mat.emissive?.setHex) {
        mat.emissive.setHex(0xf6d56a);
        if ('emissiveIntensity' in mat) mat.emissiveIntensity = amount * 0.35;
      }
    }
  });
}

/**
 * Local X drops a T-pose arm. Local Z swings it, but the right arm's axis is
 * mirrored, so the same Z sign swings the hands in opposite world directions.
 * Leg X is not mirrored: opposite signs step opposite feet.
 */
const WORLD_POSES = {
  idle: {
    duration: 1.6,
    bones: {
      leftUpperArm: [[0, -1.5, 0, -0.08], [0.8, -1.62, 0, -0.12], [1.6, -1.5, 0, -0.08]],
      rightUpperArm: [[0, -1.5, 0, 0.08], [0.8, -1.58, 0, 0.12], [1.6, -1.5, 0, 0.08]],
      leftLowerArm: [[0, -0.35, 0, 0], [0.8, -0.5, 0, 0], [1.6, -0.35, 0, 0]],
      rightLowerArm: [[0, -0.35, 0, 0], [0.8, -0.48, 0, 0], [1.6, -0.35, 0, 0]]
    }
  },
  walk: {
    duration: 0.9,
    bones: {
      leftUpperArm: [[0, -1.45, 0, -0.55], [0.45, -1.45, 0, 0.55], [0.9, -1.45, 0, -0.55]],
      rightUpperArm: [[0, -1.45, 0, -0.55], [0.45, -1.45, 0, 0.55], [0.9, -1.45, 0, -0.55]],
      leftLowerArm: [[0, -0.22, 0, 0], [0.45, -0.58, 0, 0], [0.9, -0.22, 0, 0]],
      rightLowerArm: [[0, -0.58, 0, 0], [0.45, -0.22, 0, 0], [0.9, -0.58, 0, 0]],
      leftUpperLeg: [[0, 0.68, 0, 0], [0.45, -0.52, 0, 0], [0.9, 0.68, 0, 0]],
      rightUpperLeg: [[0, -0.52, 0, 0], [0.45, 0.68, 0, 0], [0.9, -0.52, 0, 0]],
      leftLowerLeg: [[0, 0.12, 0, 0], [0.45, 0.62, 0, 0], [0.9, 0.12, 0, 0]],
      rightLowerLeg: [[0, 0.62, 0, 0], [0.45, 0.12, 0, 0], [0.9, 0.62, 0, 0]],
      hips: [[0, 0.02, 0.1, 0], [0.45, 0.02, -0.1, 0], [0.9, 0.02, 0.1, 0]],
      spine: [[0, 0.05, -0.12, 0], [0.45, 0.05, 0.12, 0], [0.9, 0.05, -0.12, 0]]
    }
  },
  run: {
    duration: 0.56,
    bones: {
      leftUpperArm: [[0, -1.4, 0, -0.75], [0.28, -1.4, 0, 0.75], [0.56, -1.4, 0, -0.75]],
      rightUpperArm: [[0, -1.4, 0, -0.75], [0.28, -1.4, 0, 0.75], [0.56, -1.4, 0, -0.75]],
      leftLowerArm: [[0, -0.2, 0, 0], [0.28, -0.7, 0, 0], [0.56, -0.2, 0, 0]],
      rightLowerArm: [[0, -0.7, 0, 0], [0.28, -0.2, 0, 0], [0.56, -0.7, 0, 0]],
      leftUpperLeg: [[0, 0.95, 0, 0], [0.28, -0.72, 0, 0], [0.56, 0.95, 0, 0]],
      rightUpperLeg: [[0, -0.72, 0, 0], [0.28, 0.95, 0, 0], [0.56, -0.72, 0, 0]],
      leftLowerLeg: [[0, 0.12, 0, 0], [0.28, 0.78, 0, 0], [0.56, 0.12, 0, 0]],
      rightLowerLeg: [[0, 0.78, 0, 0], [0.28, 0.12, 0, 0], [0.56, 0.78, 0, 0]],
      hips: [[0, 0.08, 0.14, 0], [0.28, 0.08, -0.14, 0], [0.56, 0.08, 0.14, 0]],
      spine: [[0, 0.14, -0.16, 0], [0.28, 0.14, 0.16, 0], [0.56, 0.14, -0.16, 0]]
    }
  },
  punch: {
    duration: 0.38,
    bones: {
      rightUpperArm: [[0, -1.15, 0.15, -0.85], [0.16, -0.35, -0.12, 1.15], [0.38, -1.5, 0, 0.08]],
      rightLowerArm: [[0, -1.2, 0, 0], [0.16, -0.08, 0, 0], [0.38, -0.35, 0, 0]],
      leftUpperArm: [[0, -0.85, 0.25, -0.35], [0.16, -0.7, 0.3, -0.4], [0.38, -1.5, 0, -0.08]],
      leftLowerArm: [[0, -0.85, 0, 0], [0.16, -0.8, 0, 0], [0.38, -0.35, 0, 0]],
      hips: [[0, 0.04, -0.16, 0], [0.16, 0.08, 0.38, 0], [0.38, 0, 0, 0]],
      spine: [[0, 0.02, -0.22, 0], [0.16, 0.06, 0.45, 0], [0.38, 0, 0, 0]]
    }
  },
  kick: {
    duration: 0.42,
    bones: {
      rightUpperLeg: [[0, -0.12, 0, 0], [0.14, -0.58, 0, 0], [0.24, -1.15, 0, 0], [0.42, 0, 0, 0]],
      rightLowerLeg: [[0, 0.18, 0, 0], [0.14, 1.4, 0, 0], [0.24, 0.1, 0, 0], [0.42, 0.12, 0, 0]],
      leftUpperLeg: [[0, 0.06, 0, 0], [0.24, 0.14, 0, 0], [0.42, 0, 0, 0]],
      leftLowerLeg: [[0, 0.1, 0, 0], [0.24, 0.16, 0, 0], [0.42, 0.1, 0, 0]],
      hips: [[0, 0.02, 0, 0], [0.24, -0.06, 0, -0.1], [0.42, 0, 0, 0]],
      spine: [[0, -0.02, 0, 0], [0.24, 0.1, 0, 0.08], [0.42, 0, 0, 0]],
      leftUpperArm: [[0, -1.35, 0, -0.25], [0.24, -1.15, 0, -0.65], [0.42, -1.5, 0, -0.08]],
      rightUpperArm: [[0, -1.35, 0, -0.2], [0.24, -1.3, 0, -0.45], [0.42, -1.5, 0, -0.08]]
    }
  },
  fly: {
    duration: 0.8,
    bones: {
      leftUpperArm: [[0, -0.7, 0, -1.05], [0.4, -0.55, 0, -1.2], [0.8, -0.7, 0, -1.05]],
      rightUpperArm: [[0, -0.7, 0, 1.05], [0.4, -0.55, 0, 1.2], [0.8, -0.7, 0, 1.05]],
      leftUpperLeg: [[0, 0.15, 0, 0], [0.8, 0.15, 0, 0]],
      rightUpperLeg: [[0, -0.1, 0, 0], [0.8, -0.1, 0, 0]],
      spine: [[0, 0.45, 0, 0], [0.8, 0.45, 0, 0]]
    }
  },
  jump: {
    duration: 0.4,
    bones: {
      leftUpperArm: [[0, -1.1, 0, -0.35], [0.4, -1.1, 0, -0.35]],
      rightUpperArm: [[0, -1.05, 0, 0.35], [0.4, -1.05, 0, 0.35]],
      leftUpperLeg: [[0, -0.2, 0, 0], [0.4, -0.2, 0, 0]],
      rightUpperLeg: [[0, -0.12, 0, 0], [0.4, -0.12, 0, 0]],
      spine: [[0, 0.12, 0, 0], [0.4, 0.12, 0, 0]]
    }
  },
  dawn: {
    duration: 1.2,
    bones: {
      leftUpperArm: [[0, 0.55, 0, -0.7], [0.6, 0.75, 0, -0.95], [1.2, 0.55, 0, -0.7]],
      rightUpperArm: [[0, 0.55, 0, 0.7], [0.6, 0.75, 0, 0.95], [1.2, 0.55, 0, 0.7]],
      leftLowerArm: [[0, -0.45, 0, 0], [0.6, -0.7, 0, 0], [1.2, -0.45, 0, 0]],
      rightLowerArm: [[0, -0.45, 0, 0], [0.6, -0.7, 0, 0], [1.2, -0.45, 0, 0]],
      spine: [[0, -0.08, 0, 0], [0.6, -0.14, 0, 0], [1.2, -0.08, 0, 0]]
    }
  },
  guard: {
    duration: 0.4,
    bones: {
      leftUpperArm: [[0, -0.7, 0, -0.95], [0.4, -0.7, 0, -0.95]],
      rightUpperArm: [[0, -0.7, 0, 0.95], [0.4, -0.7, 0, 0.95]],
      leftLowerArm: [[0, -0.9, 0, 0], [0.4, -0.9, 0, 0]],
      rightLowerArm: [[0, -0.9, 0, 0], [0.4, -0.9, 0, 0]]
    }
  },
  special: {
    duration: 0.55,
    bones: {
      leftUpperArm: [[0, -1.15, 0, -0.3], [0.28, 0.4, 0, -0.7], [0.55, -1.2, 0, -0.25]],
      rightUpperArm: [[0, -1.2, 0, 0.25], [0.28, -0.2, 0, 1.15], [0.55, -1.2, 0, 0.2]],
      rightLowerArm: [[0, -0.3, 0, 0], [0.28, -0.15, 0, 0], [0.55, -0.4, 0, 0]]
    }
  },
  hit: {
    duration: 0.35,
    bones: {
      spine: [[0, -0.35, 0, 0], [0.35, 0, 0, 0]],
      leftUpperArm: [[0, -0.55, 0, -0.45], [0.35, -1.3, 0, -0.2]],
      rightUpperArm: [[0, -0.55, 0, 0.45], [0.35, -1.3, 0, 0.2]]
    }
  },
  victory: {
    duration: 0.8,
    bones: {
      leftUpperArm: [[0, 1.15, 0, -0.25], [0.4, 1.35, 0, -0.15], [0.8, 1.15, 0, -0.25]],
      rightUpperArm: [[0, 1.15, 0, 0.25], [0.4, 1.35, 0, 0.15], [0.8, 1.15, 0, 0.25]]
    }
  },
  dash: {
    duration: 0.3,
    bones: {
      spine: [[0, 0.4, 0, 0], [0.3, 0.4, 0, 0]],
      leftUpperArm: [[0, -0.55, 0, -0.4], [0.3, -0.55, 0, -0.4]],
      rightUpperArm: [[0, -0.45, 0, 0.4], [0.3, -0.45, 0, 0.4]]
    }
  }
};

const REN_KAI_GUARD = {
  duration: 1.2,
  ease: true,
  bones: {
    hips: [[0, 0.04, 0.06, 0], [0.6, 0.07, 0.06, 0], [1.2, 0.04, 0.06, 0]],
    spine: [[0, 0.06, -0.06, 0], [0.6, 0.09, -0.06, 0], [1.2, 0.06, -0.06, 0]],
    leftUpperArm: [[0, -1.32, 0.12, -0.42], [0.6, -1.38, 0.14, -0.48], [1.2, -1.32, 0.12, -0.42]],
    rightUpperArm: [[0, -1.34, -0.08, 0.36], [0.6, -1.4, -0.1, 0.42], [1.2, -1.34, -0.08, 0.36]],
    leftLowerArm: [[0, -1.05, 0, 0], [0.6, -1.18, 0, 0], [1.2, -1.05, 0, 0]],
    rightLowerArm: [[0, -0.95, 0, 0], [0.6, -1.08, 0, 0], [1.2, -0.95, 0, 0]]
  }
};

const REN_KAI_POSES = {
  ...WORLD_POSES,
  idle: REN_KAI_GUARD,
  guard: REN_KAI_GUARD,
  block: REN_KAI_GUARD,
  walk: {
    duration: 0.92,
    ease: true,
    bones: {
      leftUpperArm: [[0, -1.2, 0, -0.62], [0.46, -1.2, 0, 0.62], [0.92, -1.2, 0, -0.62]],
      rightUpperArm: [[0, -1.2, 0, -0.62], [0.46, -1.2, 0, 0.62], [0.92, -1.2, 0, -0.62]],
      leftLowerArm: [[0, -0.35, 0, 0], [0.46, -0.7, 0, 0], [0.92, -0.35, 0, 0]],
      rightLowerArm: [[0, -0.7, 0, 0], [0.46, -0.35, 0, 0], [0.92, -0.7, 0, 0]],
      leftUpperLeg: [[0, 0.72, 0, 0], [0.46, -0.15, 0, 0], [0.92, 0.72, 0, 0]],
      rightUpperLeg: [[0, -0.15, 0, 0], [0.46, 0.72, 0, 0], [0.92, -0.15, 0, 0]],
      leftLowerLeg: [[0, 0.15, 0, 0], [0.23, 0.85, 0, 0], [0.46, 0.2, 0, 0], [0.92, 0.15, 0, 0]],
      rightLowerLeg: [[0, 0.2, 0, 0], [0.46, 0.15, 0, 0], [0.69, 0.85, 0, 0], [0.92, 0.2, 0, 0]],
      hips: [[0, 0.03, 0.12, 0], [0.46, 0.03, -0.12, 0], [0.92, 0.03, 0.12, 0]],
      spine: [[0, 0.08, -0.14, 0], [0.46, 0.08, 0.14, 0], [0.92, 0.08, -0.14, 0]]
    }
  },
  run: {
    duration: 0.52,
    ease: true,
    bones: {
      leftUpperArm: [[0, -1.15, 0, -0.85], [0.26, -1.15, 0, 0.85], [0.52, -1.15, 0, -0.85]],
      rightUpperArm: [[0, -1.15, 0, -0.85], [0.26, -1.15, 0, 0.85], [0.52, -1.15, 0, -0.85]],
      leftLowerArm: [[0, -0.45, 0, 0], [0.26, -1.05, 0, 0], [0.52, -0.45, 0, 0]],
      rightLowerArm: [[0, -1.05, 0, 0], [0.26, -0.45, 0, 0], [0.52, -1.05, 0, 0]],
      leftUpperLeg: [[0, 1.05, 0, 0], [0.26, -0.35, 0, 0], [0.52, 1.05, 0, 0]],
      rightUpperLeg: [[0, -0.35, 0, 0], [0.26, 1.05, 0, 0], [0.52, -0.35, 0, 0]],
      leftLowerLeg: [[0, 0.2, 0, 0], [0.13, 1.15, 0, 0], [0.26, 0.25, 0, 0], [0.52, 0.2, 0, 0]],
      rightLowerLeg: [[0, 0.25, 0, 0], [0.26, 0.2, 0, 0], [0.39, 1.15, 0, 0], [0.52, 0.25, 0, 0]],
      hips: [[0, 0.1, 0.16, 0], [0.26, 0.1, -0.16, 0], [0.52, 0.1, 0.16, 0]],
      spine: [[0, 0.18, -0.18, 0], [0.26, 0.18, 0.18, 0], [0.52, 0.18, -0.18, 0]]
    }
  },
  punch: {
    duration: 0.42,
    ease: true,
    bones: {
      rightUpperArm: [[0, -1.15, 0.2, -0.7], [0.08, -1.25, 0.35, -0.95], [0.16, -0.32, -0.1, 1.2], [0.3, -0.45, 0, 0.7], [0.42, -1.08, -0.1, 0.42]],
      rightLowerArm: [[0, -1.25, 0, 0], [0.08, -1.45, 0, 0], [0.16, -0.06, 0, 0], [0.3, -0.35, 0, 0], [0.42, -1.05, 0, 0]],
      leftUpperArm: [[0, -1.0, 0.2, -0.5], [0.16, -0.85, 0.35, -0.7], [0.42, -1.05, 0.15, -0.55]],
      leftLowerArm: [[0, -1.1, 0, 0], [0.16, -1.2, 0, 0], [0.42, -1.15, 0, 0]],
      hips: [[0, 0.04, -0.18, 0], [0.16, 0.1, 0.42, 0], [0.42, 0.04, 0.06, 0]],
      spine: [[0, 0.06, -0.28, 0], [0.16, 0.08, 0.5, 0], [0.42, 0.1, -0.08, 0]]
    }
  },
  kick: {
    duration: 0.5,
    ease: true,
    bones: {
      rightUpperLeg: [[0, -0.05, 0, 0], [0.12, -0.45, 0, 0.15], [0.24, -1.2, 0, 0], [0.38, -0.35, 0, 0], [0.5, 0, 0, 0]],
      rightLowerLeg: [[0, 0.15, 0, 0], [0.12, 1.55, 0, 0], [0.24, 0.08, 0, 0], [0.38, 0.45, 0, 0], [0.5, 0.12, 0, 0]],
      leftUpperLeg: [[0, 0.08, 0, 0], [0.24, 0.16, 0, -0.12], [0.5, 0.04, 0, 0]],
      leftLowerLeg: [[0, 0.12, 0, 0], [0.24, 0.18, 0, 0], [0.5, 0.1, 0, 0]],
      hips: [[0, 0.04, 0.04, 0], [0.24, -0.08, 0, -0.18], [0.5, 0.04, 0.06, 0]],
      spine: [[0, 0.06, 0, 0], [0.24, 0.12, 0, 0.12], [0.5, 0.1, -0.08, 0]],
      leftUpperArm: [[0, -1.05, 0.1, -0.5], [0.24, -0.9, 0.2, -0.85], [0.5, -1.05, 0.15, -0.55]],
      rightUpperArm: [[0, -1.08, 0, 0.4], [0.24, -1.15, 0, 0.15], [0.5, -1.08, -0.1, 0.42]]
    }
  },
  jab: {
    duration: 0.36,
    ease: true,
    bones: {
      leftUpperArm: [[0, -1.05, 0.15, -0.55], [0.08, -1.2, 0.4, -0.85], [0.16, -0.4, 0.05, -1.15], [0.28, -0.7, 0.1, -0.7], [0.36, -1.05, 0.15, -0.55]],
      leftLowerArm: [[0, -1.15, 0, 0], [0.08, -1.4, 0, 0], [0.16, -0.08, 0, 0], [0.28, -0.55, 0, 0], [0.36, -1.15, 0, 0]],
      rightUpperArm: [[0, -1.08, -0.1, 0.42], [0.16, -1.0, 0.15, 0.55], [0.36, -1.08, -0.1, 0.42]],
      rightLowerArm: [[0, -1.05, 0, 0], [0.16, -1.15, 0, 0], [0.36, -1.05, 0, 0]],
      hips: [[0, 0.04, 0.08, 0], [0.16, 0.06, -0.28, 0], [0.36, 0.04, 0.06, 0]],
      spine: [[0, 0.1, -0.06, 0], [0.16, 0.08, -0.32, 0], [0.36, 0.1, -0.08, 0]]
    }
  },
  roundhouse: {
    duration: 0.62,
    ease: true,
    bones: {
      rightUpperLeg: [[0, 0.05, 0, 0], [0.16, -1.15, 0, 0.35], [0.32, -0.35, 0.2, 1.15], [0.48, -0.4, 0, 0.3], [0.62, 0, 0, 0]],
      rightLowerLeg: [[0, 0.12, 0, 0], [0.16, 1.7, 0, 0], [0.32, 0.55, 0, 0], [0.48, 0.7, 0, 0], [0.62, 0.12, 0, 0]],
      leftUpperLeg: [[0, 0.1, 0, 0], [0.32, 0.22, 0, -0.25], [0.62, 0.05, 0, 0]],
      leftLowerLeg: [[0, 0.15, 0, 0], [0.32, 0.35, 0, 0], [0.62, 0.12, 0, 0]],
      hips: [[0, 0.04, 0.05, 0], [0.16, 0.1, -0.2, 0], [0.32, -0.05, 0.55, 0.15], [0.62, 0.04, 0.06, 0]],
      spine: [[0, 0.08, 0, 0], [0.32, 0.16, -0.35, 0], [0.62, 0.1, -0.08, 0]],
      leftUpperArm: [[0, -1.05, 0.15, -0.55], [0.32, -0.85, 0.3, -0.9], [0.62, -1.05, 0.15, -0.55]],
      rightUpperArm: [[0, -1.08, -0.1, 0.42], [0.32, -1.2, 0.1, 0.2], [0.62, -1.08, -0.1, 0.42]]
    }
  },
  hit: {
    duration: 0.4,
    ease: true,
    bones: {
      spine: [[0, 0.08, 0, 0], [0.08, -0.42, 0.2, 0], [0.22, -0.18, 0.08, 0], [0.4, 0.1, -0.08, 0]],
      hips: [[0, 0.04, 0.06, 0], [0.08, -0.06, 0.12, 0], [0.4, 0.04, 0.06, 0]],
      leftUpperArm: [[0, -1.05, 0.15, -0.55], [0.08, -0.7, 0.2, -0.7], [0.4, -1.05, 0.15, -0.55]],
      rightUpperArm: [[0, -1.08, -0.1, 0.42], [0.08, -0.65, 0.1, 0.7], [0.4, -1.08, -0.1, 0.42]],
      head: [[0, 0, 0, 0], [0.08, -0.25, 0.15, 0], [0.4, 0, 0, 0]]
    }
  }
};
REN_KAI_POSES.cross = REN_KAI_POSES.punch;
REN_KAI_POSES.frontkick = REN_KAI_POSES.kick;
REN_KAI_POSES.hitreact = REN_KAI_POSES.hit;

const STRIKE_POSES = ['punch', 'kick', 'special', 'dash', 'hit', 'jab', 'cross', 'frontkick', 'roundhouse', 'hitreact'];

function posesFor(def) {
  const url = def?.visual?.vrm || '';
  return url.includes('ren-kai') ? REN_KAI_POSES : WORLD_POSES;
}

function neutralEuler(boneName) {
  if (boneName === 'leftUpperArm') return [-1.5, 0, -0.08];
  if (boneName === 'rightUpperArm') return [-1.5, 0, 0.08];
  if (boneName === 'leftLowerArm' || boneName === 'rightLowerArm') return [-0.25, 0, 0];
  return [0, 0, 0];
}

function eulerQuat(x, y, z, target) {
  return target.setFromEuler(_euler.set(x, y, z));
}

function skinnedMinY(mesh) {
  if (!mesh?.isSkinnedMesh || !mesh.skeleton || !mesh.geometry?.attributes?.position) return Infinity;
  mesh.skeleton.update();
  const position = mesh.geometry.attributes.position;
  const skinIndex = mesh.geometry.attributes.skinIndex;
  const skinWeight = mesh.geometry.attributes.skinWeight;
  if (!skinIndex || !skinWeight) return Infinity;
  const vertex = new THREE.Vector3();
  const skinned = new THREE.Vector3();
  const temp = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  let minY = Infinity;
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    skinned.set(0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const weight = skinWeight.getComponent(i, k);
      if (!weight) continue;
      matrix.fromArray(mesh.skeleton.boneMatrices, skinIndex.getComponent(i, k) * 16);
      temp.copy(vertex).applyMatrix4(matrix).multiplyScalar(weight);
      skinned.add(temp);
    }
    if (skinned.y < minY) minY = skinned.y;
  }
  return minY;
}

function plantOnShadow(vrm) {
  vrm.scene.updateMatrixWorld(true);
  let sole = Infinity;
  vrm.scene.traverse((obj) => {
    if (obj.isSkinnedMesh) sole = Math.min(sole, skinnedMinY(obj));
  });
  if (Number.isFinite(sole)) vrm.scene.position.y -= sole - 0.02;
}

const _euler = new THREE.Euler();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();

function sampleEuler(keys, t, fallback, ease) {
  const series = keys || [[0, fallback[0], fallback[1], fallback[2]]];
  series.ease = !!ease;
  let i = 0;
  while (i < series.length - 1 && series[i + 1][0] <= t) i += 1;
  const a = series[i];
  const b = series[Math.min(series.length - 1, i + 1)];
  const span = Math.max(0.0001, b[0] - a[0]);
  let u = THREE.MathUtils.clamp((t - a[0]) / span, 0, 1);
  if (series.ease) u = u * u * (3 - 2 * u);
  eulerQuat(a[1], a[2], a[3], _qa);
  eulerQuat(b[1], b[2], b[3], _qb);
  return _qa.slerp(_qb, u);
}

function animeEyeMap() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = '#f7f4ef';
  g.beginPath();
  g.ellipse(64, 70, 46, 40, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#1a120e';
  g.lineWidth = 10;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(18, 46);
  g.quadraticCurveTo(64, 18, 110, 46);
  g.stroke();
  g.fillStyle = '#0f766e';
  g.beginPath();
  g.arc(64, 74, 24, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#1a120e';
  g.beginPath();
  g.arc(64, 76, 12, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(54, 64, 6, 0, Math.PI * 2);
  g.arc(74, 68, 3, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function styleRenKaiFace(vrm) {
  const head = vrm.humanoid?.getRawBoneNode('head');
  if (head) head.scale.multiplyScalar(1.08);
  for (const name of ['left_lash', 'right_lash']) {
    const lash = vrm.scene.getObjectByName(name);
    if (lash) lash.visible = false;
  }
}

function placeRenKaiEyes(vrm) {
  const head = vrm.humanoid?.getRawBoneNode('head');
  const map = animeEyeMap();
  if (!head || !map || vrm.scene.getObjectByName('left_eye_decal')) return;
  const geo = new THREE.PlaneGeometry(0.055, 0.044);
  vrm.scene.updateMatrixWorld(true);
  for (const name of ['left_eye', 'right_eye']) {
    const old = vrm.scene.getObjectByName(name);
    if (!old) continue;
    old.visible = true;
    const box = new THREE.Box3().setFromObject(old);
    const center = box.getCenter(new THREE.Vector3());
    center.x *= 0.8;
    center.z = box.max.z + 0.04;
    center.y += 0.128;
    old.visible = false;
    const eye = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide
    }));
    eye.name = `${name}_decal`;
    eye.frustumCulled = false;
    eye.renderOrder = 2;
    vrm.scene.add(eye);
    eye.position.copy(vrm.scene.worldToLocal(center.clone()));
    eye.updateMatrixWorld(true);
    head.attach(eye);
  }
}

function calmMaterials(vrm) {
  vrm.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const hair = /hair/i.test(`${obj.name || ''} ${matsOf(obj).map((m) => m.name || '').join(' ')}`);
    for (const mat of matsOf(obj)) {
      if (mat.emissive?.setRGB) mat.emissive.setRGB(0, 0, 0);
      if ('emissiveIntensity' in mat) mat.emissiveIntensity = 0;
      if (mat.shadeColorFactor?.copy && mat.color) {
        mat.shadeColorFactor.copy(mat.color).multiplyScalar(hair ? 0.35 : 0.45);
      }
      if ('shadingToonyFactor' in mat) mat.shadingToonyFactor = 0.68;
      if ('shadingShiftFactor' in mat) mat.shadingShiftFactor = 0.08;
      if ('rimLightingMixFactor' in mat) mat.rimLightingMixFactor = 0;
      if (mat.outlineColorFactor?.setRGB) mat.outlineColorFactor.setRGB(0.05, 0.04, 0.04);
      if ('outlineWidthFactor' in mat && mat.outlineWidthFactor > 0.008) mat.outlineWidthFactor = 0.0025;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
      }
      if (hair) {
        mat.side = THREE.DoubleSide;
        mat.transparent = true;
        mat.alphaTest = 0.2;
        mat.depthWrite = true;
        if (mat.color && mat.color.r + mat.color.g + mat.color.b > 1.1) mat.color.setHex(0x2a2118);
      }
      mat.needsUpdate = true;
    }
  });
}

export async function loadVrmHero(def = {}) {
  const visual = def.visual || {};
  const url = visual.vrm || VRM_URL;
  const loader = await getLoader();
  const buf = (await fetchBuffer(url)).slice(0);
  const gltf = await loader.parseAsync(buf, '');
  const vrm = gltf.userData.vrm;
  if (!vrm) throw new Error('VRM plugin did not produce userData.vrm');

  vrm.scene.traverse((obj) => {
    obj.frustumCulled = false;
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
  applyPalette(vrm, visual);
  if ((visual.vrm || '').includes('ren-kai')) {
    vrm.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      for (const mat of matsOf(obj)) {
        if ('rimLightingMixFactor' in mat) mat.rimLightingMixFactor = 0.42;
        if (mat.rimColorFactor?.setRGB) mat.rimColorFactor.setRGB(0.72, 0.88, 1);
        if ('shadingToonyFactor' in mat) mat.shadingToonyFactor = 0.84;
        if ('outlineWidthFactor' in mat && mat.outlineWidthFactor > 0) mat.outlineWidthFactor = 0.0032;
        if (/head/i.test(obj.name || '') && mat.shadeColorFactor?.copy && mat.color) {
          mat.shadeColorFactor.copy(mat.color).multiplyScalar(0.55);
          if ('shadingToonyFactor' in mat) mat.shadingToonyFactor = 0.92;
        }
        mat.needsUpdate = true;
      }
    });
    styleRenKaiFace(vrm);
  }

  const root = new THREE.Group();
  root.name = def.name || 'vrm-hero';
  root.add(vrm.scene);
  vrm.scene.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(vrm.scene);
  const builtHeight = Math.max(0.8, fitted.max.y - fitted.min.y);
  const height = visual.height || builtHeight;
  vrm.scene.position.y -= fitted.min.y;
  root.scale.setScalar(height / builtHeight);

    calmMaterials(vrm);

  const bone = (name) => vrm.humanoid?.getNormalizedBoneNode(name) || null;
  const raw = (name) => vrm.humanoid?.getRawBoneNode(name) || null;
  const poseNodes = {
    hips: raw('hips'),
    spine: raw('spine'),
    chest: raw('chest'),
    head: raw('head'),
    leftUpperArm: raw('leftUpperArm'),
    leftLowerArm: raw('leftLowerArm'),
    rightUpperArm: raw('rightUpperArm'),
    rightLowerArm: raw('rightLowerArm'),
    leftUpperLeg: raw('leftUpperLeg'),
    leftLowerLeg: raw('leftLowerLeg'),
    rightUpperLeg: raw('rightUpperLeg'),
    rightLowerLeg: raw('rightLowerLeg')
  };
  // Leg bones are authored pointing down. A zero euler has to mean that rest
  // pose; replacing the quaternion drops the pants up the back as a slab.
  const restQuat = new Map();
  for (const node of Object.values(poseNodes)) {
    if (node) restQuat.set(node, node.quaternion.clone());
  }
  const mixer = new THREE.AnimationMixer(vrm.scene);
  root.userData.mixer = mixer;
  const POSES = posesFor(def);
  const renKai = (visual.vrm || '').includes('ren-kai');
  const poseClips = new Map();
  for (const [name, spec] of Object.entries(POSES)) {
    const tracks = [];
    for (const [boneName, node] of Object.entries(poseNodes)) {
      if (!node) continue;
      const series = spec.bones[boneName] || [
        [0, ...neutralEuler(boneName)],
        [spec.duration, ...neutralEuler(boneName)]
      ];
      const times = new Float32Array(series.length);
      const values = new Float32Array(series.length * 4);
      series.forEach((key, index) => {
        times[index] = key[0];
        eulerQuat(key[1], key[2], key[3], _qa).toArray(values, index * 4);
      });
      tracks.push(new THREE.QuaternionKeyframeTrack(`${node.name}.quaternion`, times, values));
    }
    poseClips.set(name, new THREE.AnimationClip(name, spec.duration, tracks));
  }
  let clipAction = null;
  let clipKey = '';
  let poseClock = 0;
  function writeBones(name, time, weight = 1) {
    const spec = POSES[name] || POSES.idle;
    const duration = spec.duration || 1;
    const holdEnd = STRIKE_POSES.includes(name) && !loopStrikes;
    const looped = holdEnd
      ? Math.min(time, duration)
      : ((time % duration) + duration) % duration;
    const blend = Math.max(0, Math.min(1, weight));
    for (const [boneName, node] of Object.entries(poseNodes)) {
      if (!node) continue;
      const fallback = neutralEuler(boneName);
      const full = sampleEuler(spec.bones[boneName], looped, fallback, !!spec.ease);
      _qc.copy(full);
      if (blend < 0.999) {
        eulerQuat(fallback[0], fallback[1], fallback[2], _qb);
        _qb.slerp(_qc, blend);
        _qc.copy(_qb);
      }
      const rest = restQuat.get(node);
      node.quaternion.copy(rest || _qc);
      if (rest) node.quaternion.multiply(_qc);
    }
  }
  function playClip(name, dt, weight = 1) {
    const clip = poseClips.get(name) || poseClips.get('idle');
    if (!clip || !poseNodes.leftUpperArm) return false;
    if (vrm.humanoid) vrm.humanoid.autoUpdateHumanBones = false;
    if (clipKey !== name) {
      clipAction?.stop();
      clipAction = mixer.clipAction(clip);
      clipAction.reset().setLoop(THREE.LoopRepeat, Infinity).play();
      clipAction.timeScale = 1;
      clipKey = name;
      poseClock = 0;
    }
    poseClock += dt;
    mixer.update(dt);
    writeBones(name, poseClock, weight);
    return true;
  }
  const hips = bone('hips');
  const spine = bone('spine');
  const chest = bone('chest');
  const head = bone('head');
  const lUpper = bone('leftUpperArm');
  const lLower = bone('leftLowerArm');
  const rUpper = bone('rightUpperArm');
  const rLower = bone('rightLowerArm');
  const lThigh = bone('leftUpperLeg');
  const lShin = bone('leftLowerLeg');
  const lFoot = bone('leftFoot');
  const rThigh = bone('rightUpperLeg');
  const rShin = bone('rightLowerLeg');
  const rFoot = bone('rightFoot');
  const hipRest = hips ? hips.position.clone() : new THREE.Vector3();

  const aura = new THREE.Mesh(
    new THREE.SphereGeometry(0.46, 18, 14),
    new THREE.MeshBasicMaterial({
      color: hexOf(visual.aura, AUTHORED.aura),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  aura.name = 'ren-aura';
  aura.position.y = 0.9;
  aura.scale.set(1, 1.7, 1);
  root.add(aura);

  const auraShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.52, 20, 16),
    new THREE.MeshBasicMaterial({
      color: 0xf6d56a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.FrontSide
    })
  );
  auraShell.name = 'ren-aura-shell';
  auraShell.position.y = 0.9;
  auraShell.scale.set(1.02, 1.55, 1.02);
  root.add(auraShell);

  const auraLight = new THREE.PointLight(0xf6d56a, 0, 6, 2);
  auraLight.position.y = 1.1;
  auraLight.name = 'ren-aura-light';
  root.add(auraLight);

  const motes = new THREE.Group();
  motes.name = 'ren-aura-motes';
  for (let i = 0; i < 10; i += 1) {
    const mote = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 8, 6),
      new THREE.MeshBasicMaterial({
        color: i % 2 ? 0xfff4c4 : 0x7dd3fc,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending
      })
    );
    mote.userData.orbit = i / 10;
    motes.add(mote);
  }
  root.add(motes);

  const blast = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 16, 12),
    new THREE.MeshBasicMaterial({
      color: hexOf(visual.aura, AUTHORED.aura),
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    })
  );
  blast.name = 'energy-blast';
  blast.position.set(0, -0.08, 0.2);
  blast.scale.setScalar(0.01);
  (raw('rightHand') || root).add(blast);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.38, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  root.add(shadow);

  const gold = new THREE.Color(0xf6d56a);
  const auraColor = new THREE.Color(hexOf(visual.aura, AUTHORED.aura));
  let facing = 1;
  let anim = 'idle';
  let animT = 0;
  let attackT = 0;
  let blinkT = Math.random() * 2;
  let stride = 0;
  let powerOn = false;
  let powerAmt = 0;
  let loopStrikes = false;

  function setExpr(name, value) {
    vrm.expressionManager?.setValue(name, value);
  }

  function setFacing(dir) {
    facing = dir >= 0 ? 1 : -1;
    root.rotation.y = facing >= 0 ? 0 : Math.PI;
  }

  function setAnim(name) {
    if (anim !== name) {
      anim = name;
      animT = 0;
      if (STRIKE_POSES.includes(name) || name === 'dash') attackT = 0;
    }
  }

  function setPower(on) {
    powerOn = !!on;
  }

  function poseBone(node, x = 0, y = 0, z = 0) {
    if (node) node.rotation.set(x, y, z);
  }

  function resetPose() {
    for (const node of [hips, spine, chest, head, lUpper, lLower, rUpper, rLower, lThigh, lShin, lFoot, rThigh, rShin, rFoot]) {
      if (node) node.rotation.set(0, 0, 0);
    }
    if (hips) hips.position.copy(hipRest);
  }

  function animate(dt, state = {}) {
    animT += dt;
    attackT += dt;
    blinkT += dt;

    const moving = !!state.moving;
    const sprint = !!state.sprint;
    const horiz = Number.isFinite(state.horizSpeed)
      ? state.horizSpeed
      : (moving ? (sprint ? 6 : 3.2) : 0);
    const airborne = !!state.airborne;
    const guarding = !!state.guarding || anim === 'guard';
    const flying = !!state.flying || anim === 'fly';
    // moveSpeed is floored above zero even when the avatar is still.
    // Gait follows real horizontal speed, with a dead zone so idle can settle.
    const GAIT_DEAD = 0.45;
    const gait = horiz <= GAIT_DEAD ? 0 : Math.min(1, (horiz - GAIT_DEAD) / 2.6);

    let pose = anim;
    if (!state.forcePose && !STRIKE_POSES.includes(anim) && anim !== 'victory') {
      if (flying) pose = 'fly';
      else if (airborne) pose = 'jump';
      else if (guarding) pose = 'guard';
      else if (gait > 0.02 && ((sprint && horiz > 2.4) || horiz > 6)) pose = 'run';
      else if (gait > 0.02) pose = 'walk';
      else pose = 'idle';
    }

    const clipPose = powerOn && (pose === 'idle' || pose === 'victory') ? 'dawn' : pose;
    const poseWeight = (pose === 'walk' || pose === 'run') ? gait : 1;
    const clipPlayed = playClip(clipPose, dt, poseWeight);
    if (clipPlayed && STRIKE_POSES.includes(pose) && !loopStrikes) {
      const limit = (POSES[pose] && POSES[pose].duration) || 0.4;
      if (attackT >= limit) setAnim(gait > 0.02 ? (horiz > 6 || sprint ? 'run' : 'walk') : 'idle');
    }
    if (renKai && hips && (pose === 'idle' || pose === 'guard' || pose === 'block')) {
      const bounce = (Math.sin(animT * 3.6) * 0.5 + 0.5) * 0.016;
      hips.position.y = hipRest.y + bounce;
    }
    let shout = 0;
    if (!clipPlayed) {
    if (vrm.humanoid) vrm.humanoid.autoUpdateHumanBones = true;
    resetPose();

    if (pose === 'idle') {
      if (hips) hips.position.y = hipRest.y + Math.sin(animT * 2.2) * 0.012;
      poseBone(lUpper, Math.sin(animT * 1.5) * 0.05, 0, 0);
      poseBone(rUpper, Math.sin(animT * 1.5 + 1) * 0.05, 0, 0);
      aura.material.opacity *= 0.9;
    }

    if (pose === 'walk' || pose === 'run') {
      const isRun = pose === 'run';
      if (typeof state.stridePhase === 'number') stride = state.stridePhase;
      else stride += Math.max(0.4, state.horizSpeed || horiz || (isRun ? 6 : 3)) * dt * (isRun ? 1.6 : 1.2);
      const phase = stride * (isRun ? 2.4 : 2.0);
      const amp = isRun ? 1.05 : 0.75;
      const left = Math.sin(phase) * amp;
      const right = -left;
      poseBone(lThigh, left * 0.7);
      poseBone(rThigh, right * 0.7);
      poseBone(lShin, 0.15 + Math.max(0, -left) * (isRun ? 1.15 : 0.95));
      poseBone(rShin, 0.15 + Math.max(0, -right) * (isRun ? 1.15 : 0.95));
      poseBone(lFoot, Math.sin(phase + 0.55) * (isRun ? 0.4 : 0.28));
      poseBone(rFoot, Math.sin(phase + Math.PI + 0.55) * (isRun ? 0.4 : 0.28));
      poseBone(lUpper, -left * (isRun ? 1.05 : 0.85));
      poseBone(rUpper, -right * (isRun ? 1.05 : 0.85));
      poseBone(lLower, 0.25 + Math.max(0, left) * 0.4);
      poseBone(rLower, 0.25 + Math.max(0, right) * 0.4);
      poseBone(hips, isRun ? 0.12 : 0.06, Math.sin(phase) * (isRun ? 0.16 : 0.1), Math.sin(phase) * 0.05);
      poseBone(spine, isRun ? 0.18 : 0.06, -Math.sin(phase) * 0.08, Math.sin(phase) * 0.04);
      poseBone(head, 0, Math.sin(phase) * 0.05, 0);
      if (hips) hips.position.y = hipRest.y + Math.abs(Math.sin(phase)) * (isRun ? 0.06 : 0.035);
      aura.material.opacity = isRun ? 0.14 : 0.06;
    }

    if (pose === 'fly') {
      poseBone(lThigh, -0.35);
      poseBone(rThigh, 0.15);
      poseBone(lShin, 0.5);
      poseBone(rShin, 0.3);
      poseBone(lUpper, -0.4, 0, 0.9);
      poseBone(rUpper, -0.4, 0, -0.9);
      poseBone(spine, 0.45);
      poseBone(hips, 0.2);
      aura.material.opacity = 0.28 + Math.sin(animT * 8) * 0.08;
      aura.scale.set(1.15, 1.8, 1.15);
      shadow.material.opacity = 0.08;
    } else if (pose === 'jump') {
      poseBone(lThigh, -0.55);
      poseBone(rThigh, -0.35);
      poseBone(lShin, 0.7);
      poseBone(rShin, 0.55);
      poseBone(lUpper, -0.7);
      poseBone(rUpper, -0.45);
      poseBone(spine, 0.12);
      shadow.material.opacity = 0.12;
    } else if (pose !== 'fly') {
      shadow.material.opacity = 0.28;
      aura.scale.set(1, 1.7, 1);
    }

    if (pose === 'guard') {
      poseBone(lUpper, -1.2, 0.2, 0.6);
      poseBone(rUpper, -1.2, -0.2, -0.6);
      poseBone(lLower, -1.1);
      poseBone(rLower, -1.1);
      poseBone(spine, 0.15);
      aura.material.opacity = 0.2;
    }

    if (pose === 'punch') {
      const t = Math.min(1, attackT / 0.28);
      const strike = t < 0.5 ? t * 2 : (1 - t) * 2;
      shout = strike;
      poseBone(rUpper, -1.7 * strike, 0, -0.35);
      poseBone(rLower, -0.4 * strike);
      poseBone(spine, 0, 0.45 * strike * facing, 0);
      poseBone(lUpper, 0.35);
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
      aura.material.opacity = 0.22 * strike;
    }

    if (pose === 'kick') {
      const t = Math.min(1, attackT / 0.36);
      const strike = t < 0.45 ? t / 0.45 : (1 - t) / 0.55;
      shout = strike * 0.7;
      poseBone(rThigh, -1.35 * strike);
      poseBone(rShin, 0.35 * strike);
      poseBone(spine, 0, 0, -0.15 * strike);
      poseBone(lUpper, 0.4);
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
      aura.material.opacity = 0.22 * strike;
    }

    if (pose === 'dash') {
      const t = Math.min(1, attackT / 0.3);
      poseBone(spine, 0.4);
      poseBone(lUpper, -1.15);
      poseBone(rUpper, -1.0);
      poseBone(lThigh, -0.4);
      poseBone(rThigh, 0.45);
      if (t >= 1) setAnim(moving ? 'run' : 'idle');
      aura.material.opacity = 0.3;
    }

    let charge = 0;
    if (pose === 'special') {
      const t = Math.min(1, attackT / 0.55);
      charge = Math.sin(t * Math.PI);
      shout = charge;
      poseBone(lUpper, -1.35 * charge, 0.15, 0.35);
      poseBone(rUpper, -0.4, 0, -0.8 * charge);
      poseBone(rLower, -0.5 * charge);
      poseBone(spine, -0.1 * charge);
      aura.material.opacity = 0.18 + charge * 0.4;
      aura.scale.setScalar(1 + charge * 0.35);
      blast.scale.setScalar(0.2 + charge * 2.4);
      blast.material.opacity = 0.35 + charge * 0.6;
      blast.position.z = 0.2 + charge * 0.85;
      if (t >= 1) setAnim(moving ? 'walk' : 'idle');
    } else {
      blast.scale.setScalar(0.01);
      blast.material.opacity = 0;
      blast.position.z = 0.2;
    }

    if (pose === 'hit') {
      const t = Math.min(1, attackT / 0.35);
      poseBone(spine, -0.3);
      poseBone(head, 0.25);
      poseBone(lUpper, 0.45);
      poseBone(rUpper, 0.45);
      if (t >= 1) setAnim('idle');
    }

    if (pose === 'victory') {
      poseBone(lUpper, -2.4, 0, 0.25);
      poseBone(rUpper, -2.4, 0, -0.25);
      if (hips) hips.position.y = hipRest.y + Math.abs(Math.sin(animT * 6)) * 0.05;
      aura.material.opacity = 0.32;
    }
    }

    const targetPower = powerOn || pose === 'special' ? 1 : 0;
    powerAmt += (targetPower - powerAmt) * Math.min(1, dt * 6);
    tintHair(vrm, powerAmt, gold);
    const showAura = powerOn || pose === 'special';
    if (showAura) {
      aura.material.opacity = 0;
      auraShell.material.opacity = 0.18 + Math.sin(animT * 6) * 0.03;
      auraShell.scale.set(1.02, 1.28, 1.02);
      auraLight.intensity = 0.35;
      motes.children.forEach((mote, index) => {
        const ang = animT * 1.7 + mote.userData.orbit * Math.PI * 2;
        const radius = 0.42 + (index % 3) * 0.08;
        mote.position.set(Math.cos(ang) * radius, 0.85 + Math.sin(ang * 1.3) * 0.28, Math.sin(ang) * radius);
        mote.material.opacity = 0.55;
        mote.scale.setScalar(0.55);
      });
    } else {
      powerAmt = 0;
      aura.material.color.setHex(hexOf(visual.aura, AUTHORED.aura));
      aura.material.opacity = 0;
      aura.scale.set(1, 1.7, 1);
      auraShell.material.opacity = 0;
      auraShell.scale.set(1.02, 1.55, 1.02);
      auraLight.intensity = 0;
      motes.children.forEach((mote) => { mote.material.opacity = 0; });
    }
    if (pose !== 'special') {
      blast.scale.setScalar(0.01);
      blast.material.opacity = 0;
    }

    const cycle = blinkT % 3.8;
    const blink = cycle > 3.55 ? Math.sin(((cycle - 3.55) / 0.25) * Math.PI) : 0;
    setExpr('blink', shout > 0.2 ? 0 : blink);
    setExpr('aa', shout);
    setExpr('determined', Math.max(powerAmt * 0.7, pose === 'punch' || pose === 'special' ? 0.85 : 0));

    vrm.update(dt);
    if (clipPlayed) writeBones(clipPose, poseClock, poseWeight);
    if (renKai && !vrm.scene.getObjectByName('left_eye_decal')) {
      root.userData.eyeFrame = (root.userData.eyeFrame || 0) + 1;
      if (root.userData.eyeFrame >= 3) placeRenKaiEyes(vrm);
    }
  }

  function dispose() {
    const seen = new Set();
    root.traverse((obj) => {
      if (obj.geometry && !seen.has(obj.geometry)) {
        seen.add(obj.geometry);
        obj.geometry.dispose();
      }
      for (const mat of matsOf(obj)) {
        if (seen.has(mat)) continue;
        seen.add(mat);
        mat.map?.dispose?.();
        mat.dispose?.();
      }
    });
  }

  // Rebind from the file rest pose. Bone matrices stay stale until
  // updateMatrix, and a stale inverse lifts the shin meshes up the back.
  root.updateMatrixWorld(true);
  const rebound = new Set();
  vrm.scene.traverse((obj) => {
    if (!obj.isSkinnedMesh || !obj.skeleton || rebound.has(obj.skeleton)) return;
    rebound.add(obj.skeleton);
    for (const bone of obj.skeleton.bones) {
      bone.updateMatrix();
      bone.matrixWorldNeedsUpdate = true;
    }
    root.updateMatrixWorld(true);
    obj.skeleton.calculateInverses();
  });

  setFacing(1);
  animate(0.016, {});
  plantOnShadow(vrm);

  return {
    root,
    vrm,
    bones: {
      hips,
      torso: spine,
      head,
      leftArm: { arm: lUpper, upper: lUpper, forearm: lLower },
      rightArm: { arm: rUpper, upper: rUpper, forearm: rLower },
      leftLeg: { leg: lThigh, thigh: lThigh, shin: lShin, foot: lFoot },
      rightLeg: { leg: rThigh, thigh: rThigh, shin: rShin, foot: rFoot },
      aura
    },
    setFacing,
    setAnim,
    setPower,
    animate,
    dispose,
    height,
    kind: 'vrm',
    vrmUrl: url,
    figure: visual.figure || 'masculine',
    setStrikeLoop(on) { loopStrikes = !!on; },
    get anim() { return anim; },
    get power() { return powerOn; }
  };
}

/** Drop every blocky stand-in, including outlines and shadow casters. */
export function purgeFallbackMeshes(root) {
  if (!root) return;
  const doomed = [];
  root.traverse((obj) => {
    if (obj === root) return;
    const marked = obj.userData?.fallbackMesh || obj.name === 'hero-placeholder' || obj.name === 'hero-fallback';
    if (!marked) return;
    if (obj.parent?.userData?.fallbackMesh || obj.parent?.name === 'hero-placeholder' || obj.parent?.name === 'hero-fallback') return;
    doomed.push(obj);
  });
  for (const obj of doomed) {
    obj.traverse((child) => {
      child.visible = false;
      if (child.isMesh || child.isSkinnedMesh) {
        child.castShadow = false;
        child.receiveShadow = false;
      }
    });
    obj.removeFromParent?.();
    obj.parent?.remove(obj);
  }
}

/**
 * Replace one placeholder without touching its siblings. Battle puts both
 * fighters on the same scene, and a scene-wide fallback purge deleted the
 * opponent when the player's VRM arrived first.
 */
export function adoptHeroModel(placeholderRoot, nextRoot) {
  const parent = placeholderRoot?.parent;
  if (!parent || !nextRoot) return false;
  const pos = placeholderRoot.position.clone();
  const quat = placeholderRoot.quaternion.clone();
  placeholderRoot.traverse((obj) => {
    obj.visible = false;
    if (obj.isMesh || obj.isSkinnedMesh) {
      obj.castShadow = false;
      obj.receiveShadow = false;
    }
  });
  placeholderRoot.removeFromParent();
  parent.add(nextRoot);
  nextRoot.position.copy(pos);
  nextRoot.quaternion.copy(quat);
  nextRoot.visible = true;
  return true;
}

export function scheduleHeroUpgrade(model, def) {
  if (!model?.root || !isVrmHero(def) || prefersProceduralHero()) return Promise.resolve(null);
  const placeholder = model;
  return loadVrmHero(def).then((next) => {
    if (!adoptHeroModel(placeholder.root, next.root)) {
      next.dispose?.();
      return null;
    }
    try { placeholder.dispose?.(); } catch { /* the stand-in is already detached */ }
    return next;
  }).catch((err) => {
    console.warn('VRM failed, keeping the mesh hero.', err);
    if (placeholder.root) placeholder.root.visible = true;
    return null;
  });
}
