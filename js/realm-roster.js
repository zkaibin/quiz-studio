// Realm Quest heroes, shared Arena Clash rigs and bosses.

const FALLBACK_PRESETS = [
  {
    id: 'ren_kai',
    name: 'Ren Kai',
    blurb: 'Hero · spiky-haired kid martial artist. Teal gi, coral wraps, Dawn Form.',
    tag: 'Hero',
    visual: {
      model: 'glb',
      glb: 'assets/realm/cast/ren_kai.glb',
      figure: 'masculine', outfitStyle: 'gi', hairStyle: 'spiky',
      hair: 0x2a2118, skin: 0xf3c7a5, outfit: 0x0f766e, undershirt: 0xf8f1e3,
      pants: 0xf4efe4, boots: 0x3f3a36, gloves: 0xfb7185,
      accent: 0xf5c542, aura: 0x7dd3fc, eyeColor: 0x0f766e, height: 1.62, build: 'athletic'
    }
  },
  {
    id: 'kael_voss',
    name: 'Kael Voss',
    blurb: 'Rival · proud fighter in an indigo coat, silver swept hair.',
    tag: 'Rival',
    visual: {
      model: 'glb', glb: 'assets/realm/cast/kael_voss.glb',
      figure: 'masculine', outfitStyle: 'default', hairStyle: 'short',
      hair: 0xb8bcc8, skin: 0xdbb080, outfit: 0x1e295f, pants: 0xedf0f5,
      boots: 0x1a1a24, gloves: 0xc0c6d1, accent: 0xd12838,
      aura: 0x38bdf8, eyeColor: 0x731e29, height: 1.7, build: 'athletic'
    }
  },
  {
    id: 'mira_sol',
    name: 'Mira Sol',
    blurb: 'Heroine · honey-haired tinkerer in a charcoal gadget jacket.',
    tag: 'Heroine',
    visual: {
      model: 'glb', glb: 'assets/realm/cast/mira_sol.glb',
      figure: 'feminine', outfitStyle: 'default', hairStyle: 'bob',
      hair: 0xdbad47, skin: 0xedbda0, outfit: 0x1a1f29, pants: 0x2e6bb8,
      boots: 0x1e1e24, gloves: 0x34b8b3, accent: 0xf2c747,
      aura: 0xfde68a, eyeColor: 0x1f619e, height: 1.66, build: 'athletic'
    }
  },
  {
    id: 'orin_quill',
    name: 'Orin Quill',
    blurb: 'Mentor · tall mystic in plum robes. No antennae, no green skin.',
    tag: 'Mentor',
    visual: {
      model: 'glb', glb: 'assets/realm/cast/orin_quill.glb',
      figure: 'masculine', outfitStyle: 'default', hairStyle: 'long',
      hair: 0x1f141a, skin: 0x9e6b4d, outfit: 0x522961, pants: 0xc79e6b,
      boots: 0x2e1a1f, gloves: 0x8c5c38, accent: 0xc79e47,
      aura: 0xc4b5fd, eyeColor: 0x59381f, height: 1.95, build: 'tall'
    }
  },
  {
    id: 'vesper_lane',
    name: 'Vesper Lane',
    blurb: 'Villain · elegant duelist in a violet gown and pale hair.',
    tag: 'Villain',
    visual: {
      model: 'glb', glb: 'assets/realm/cast/vesper_lane.glb',
      figure: 'feminine', outfitStyle: 'default', hairStyle: 'bun',
      hair: 0xb89ed1, skin: 0xe6c7bd, outfit: 0x5c297a, pants: 0xdbc7eb,
      boots: 0x331a38, gloves: 0xc79e47, accent: 0xebc247,
      aura: 0xc084fc, eyeColor: 0x6b297a, height: 1.7, build: 'athletic'
    }
  },
  {
    id: 'scout',
    name: 'Kai River',
    blurb: 'Base · male sharp blue explorer with neat hair.',
    tag: 'Base',
    visual: {
      figure: 'masculine', hairStyle: 'short', hair: 0x1e293b, skin: 0xe0b090,
      outfit: 0x0369a1, pants: 0x0f172a, boots: 0x1e3a8a,
      accent: 0x38bdf8, aura: 0x7dd3fc, eyeColor: 0x1d4ed8, height: 1.78, build: 'athletic'
    }
  },
  {
    id: 'ember',
    name: 'Riven Ash',
    blurb: 'Base · male bold undercut and warm armor tones.',
    tag: 'Base',
    visual: {
      figure: 'masculine', hairStyle: 'undercut', hair: 0x1c1917, skin: 0xd9a066,
      outfit: 0xea580c, pants: 0x7c2d12, boots: 0x1e293b,
      accent: 0xfbbf24, aura: 0xfb923c, eyeColor: 0xb45309, height: 1.82, build: 'athletic'
    }
  },
  {
    id: 'lotus',
    name: 'Aria Sol',
    blurb: 'Base · female elegant bun, soft red dress silhouette.',
    tag: 'Base',
    visual: {
      figure: 'feminine', hairStyle: 'bun', hair: 0xf59e0b, skin: 0xf2c7a8,
      outfit: 0xe11d48, pants: 0x9f1239, boots: 0xfef3c7,
      accent: 0xfbbf24, aura: 0xfb7185, eyeColor: 0xbe123c, height: 1.62, build: 'compact'
    }
  },
  {
    id: 'tide',
    name: 'Mira Tide',
    blurb: 'Base · female long seafoam hair and graceful build.',
    tag: 'Base',
    visual: {
      figure: 'feminine', hairStyle: 'wavy', hair: 0x2dd4bf, skin: 0xf0c9ae,
      outfit: 0x0f766e, pants: 0x134e4a, boots: 0xecfdf5,
      accent: 0x99f6e4, aura: 0x5eead4, eyeColor: 0x0f766e, height: 1.68, build: 'athletic'
    }
  },
  {
    id: 'nova',
    name: 'Luna Nova',
    blurb: 'Base · female violet ponytail and luminous eyes.',
    tag: 'Base',
    visual: {
      figure: 'feminine', hairStyle: 'ponytail', hair: 0x6d28d9, skin: 0xe8b896,
      outfit: 0x7c3aed, pants: 0x4c1d95, boots: 0xf5f3ff,
      accent: 0xe9d5ff, aura: 0xc4b5fd, eyeColor: 0x7c3aed, height: 1.66, build: 'athletic'
    }
  },
  {
    id: 'grove',
    name: 'Thorn Vale',
    blurb: 'Base · male tall forest guardian silhouette.',
    tag: 'Base',
    visual: {
      figure: 'masculine', hairStyle: 'short', hair: 0x365314, skin: 0xc4a574,
      outfit: 0x166534, pants: 0x14532d, boots: 0xf8fafc,
      accent: 0xa3e635, aura: 0xbef264, eyeColor: 0x3f6212, height: 1.9, build: 'tall'
    }
  },
  {
    "id": "chibi_poppy",
    "name": "Poppy",
    "tag": "Chibi Arena",
    "blurb": "Twin buns, rose eyes and a ribbon sash.",
    "visual": {
      "model": "glb",
      "glb": "assets/realm/cast/chibi_poppy.glb",
      "figure": "feminine",
      "hairStyle": "buns",
      "outfitStyle": "gi",
      "skin": 16768969,
      "hair": 7419214,
      "outfit": 4345218,
      "pants": 3160407,
      "boots": 16774633,
      "accent": 16729966,
      "gloves": 16729966,
      "aura": 16751052,
      "eyeColor": 11155554,
      "undershirt": 16774638,
      "height": 1.62,
      "build": "athletic"
    }
  },
  {
    "id": "chibi_kai",
    "name": "Kai",
    "tag": "Chibi Arena",
    "blurb": "Swept hair, a scarlet tunic and cobalt boots.",
    "visual": {
      "model": "glb",
      "glb": "assets/realm/cast/chibi_kai.glb",
      "figure": "masculine",
      "hairStyle": "swept",
      "outfitStyle": "gi",
      "skin": 16768969,
      "hair": 2433343,
      "outfit": 14033986,
      "pants": 9377586,
      "boots": 2444212,
      "accent": 16775133,
      "gloves": 16775133,
      "aura": 6408959,
      "eyeColor": 3176887,
      "undershirt": 16774638,
      "height": 1.62,
      "build": "athletic"
    }
  },
  {
    "id": "chibi_mint",
    "name": "Mint",
    "tag": "Chibi Arena",
    "blurb": "Teal bob, peach blossom and a seafoam jacket.",
    "visual": {
      "model": "glb",
      "glb": "assets/realm/cast/chibi_mint.glb",
      "figure": "feminine",
      "hairStyle": "bob",
      "outfitStyle": "gi",
      "skin": 16768969,
      "hair": 1459020,
      "outfit": 4703661,
      "pants": 1595492,
      "boots": 16774633,
      "accent": 16750470,
      "gloves": 16750470,
      "aura": 7667679,
      "eyeColor": 1477760,
      "undershirt": 16774638,
      "height": 1.62,
      "build": "athletic"
    }
  },
  {
    "id": "son_goku",
    "name": "Goku",
    "tag": "Arena Clash",
    "blurb": "Orange gi, blue sash and sky-high black spikes.",
    "visual": {
      "model": "glb",
      "glb": "assets/realm/cast/son_goku.glb",
      "figure": "masculine",
      "hairStyle": "spiky",
      "outfitStyle": "gi",
      "skin": 16760724,
      "hair": 1644576,
      "outfit": 16748557,
      "pants": 16748557,
      "boots": 1321814,
      "accent": 1132672,
      "gloves": 1132672,
      "aura": 4377343,
      "eyeColor": 1446685,
      "height": 1.93,
      "build": "athletic"
    }
  },
  {
    "id": "nezha",
    "name": "Nezha",
    "tag": "Arena Clash",
    "blurb": "Lotus fighter with red ribbons and golden fire wheels.",
    "visual": {
      "model": "glb",
      "glb": "assets/realm/cast/nezha.glb",
      "figure": "masculine",
      "hairStyle": "bun",
      "outfitStyle": "gi",
      "skin": 16765611,
      "hair": 1644576,
      "outfit": 15544387,
      "pants": 3221577,
      "boots": 1321814,
      "accent": 16761402,
      "gloves": 16761402,
      "aura": 16742442,
      "eyeColor": 1446685,
      "height": 1.6,
      "build": "athletic"
    }
  }
];

const captain={
  "id": "gale_captain",
  "missionId": "quay_duel",
  "title": "Gale Captain",
  "characterId": "gale_captain",
  "biome": "quay",
  "position": {
    "x": 0,
    "z": -80
  },
  "blurb": "Guard the opening blast and watch for a low-health rush.",
  "xpReward": 65,
  "difficulty": "hard",
  "hpMul": 1.35,
  "visual": {
    "model": "glb",
    "glb": "assets/realm/cast/kael_voss.glb",
    "figure": "masculine",
    "hair": 14087405,
    "outfit": 9118781,
    "aura": 16750140,
    "accent": 16764264,
    "height": 1.8
  }
};
const warden={
  "id": "tide_warden",
  "missionId": "tide_duel",
  "title": "Tide Warden",
  "characterId": "tide_warden",
  "biome": "mountain",
  "position": {
    "x": 18,
    "z": 90
  },
  "blurb": "A guardian drawn from the lake by the mountain bell.",
  "xpReward": 60,
  "difficulty": "hard",
  "hpMul": 1.3,
  "visual": {
    "model": "glb",
    "glb": "assets/realm/cast/tide.glb",
    "figure": "feminine",
    "hair": 11792383,
    "outfit": 3158652,
    "aura": 3792875,
    "accent": 16764264,
    "height": 1.7
  }
};
const FALLBACK_BOSSES = [
  {
    id: 'city_echo',
    missionId: 'battle_city',
    title: 'Street Phantom',
    characterId: 'street_phantom',
    biome: 'city',
    position: { x: 24, z: 12 },
    blurb: 'A precise street champion waits near the plaza towers.',
    xpReward: 80,
    difficulty: 'normal',
    hpMul: 0.6,
    visual: {
      model: 'glb', glb: 'assets/realm/cast/mira_sol.glb', figure: 'feminine',
      hairStyle: 'bob', hair: 0xdbad47, skin: 0xedbda0,
      outfit: 0x1a1f29, pants: 0x2e6bb8, boots: 0x1e1e24,
      accent: 0xf2c747, aura: 0xfde68a, eyeColor: 0x1f619e, height: 1.66, build: 'athletic'
    }
  },
  {
    id: 'forest_echo',
    missionId: 'battle_forest',
    title: 'Verdant Fist',
    characterId: 'verdant_fist',
    biome: 'forest',
    position: { x: 120, z: 30 },
    blurb: 'A tall mentor in plum robes guards the deep grove.',
    xpReward: 100,
    difficulty: 'normal',
    hpMul: 1.1,
    visual: {
      model: 'glb', glb: 'assets/realm/cast/orin_quill.glb',
      hairStyle: 'long', hair: 0x1f141a, skin: 0x9e6b4d,
      outfit: 0x522961, pants: 0xc79e6b, boots: 0x2e1a1f,
      accent: 0xc79e47, aura: 0xc4b5fd, eyeColor: 0x59381f, height: 1.92, build: 'tall'
    }
  },
  {
    id: 'peak_echo',
    missionId: 'battle_peak',
    title: 'Peak Sovereign',
    characterId: 'peak_sovereign',
    biome: 'mountain',
    position: { x: 25, z: 220 },
    blurb: 'The mountain shrine answers only to a true challenger.',
    xpReward: 140,
    difficulty: 'hard',
    hpMul: 1.25,
    visual: {
      model: 'glb', glb: 'assets/realm/cast/vesper_lane.glb', figure: 'feminine',
      hairStyle: 'bun', hair: 0xb89ed1, skin: 0xe6c7bd,
      outfit: 0x5c297a, pants: 0xdbc7eb, boots: 0x331a38,
      accent: 0xebc247, aura: 0xc084fc, eyeColor: 0x6b297a, height: 1.78, build: 'athletic'
    }
  }
];

export let AVATAR_PRESETS = FALLBACK_PRESETS.map((p) => ({ ...p, visual: { ...p.visual } }));
export let REALM_BOSSES = [...FALLBACK_BOSSES,warden,captain].map((b) => ({ ...b, position: { ...b.position }, visual: { ...b.visual } }));

export function hydrateRoster({ avatars, bosses } = {}) {
  if (Array.isArray(avatars) && avatars.length) {
    AVATAR_PRESETS = avatars.map((p) => ({ ...p, visual: { ...p.visual } }));
  }
  if (Array.isArray(bosses) && bosses.length) {
    const missing=[warden,captain].filter(extra=>!bosses.some(b=>b.id===extra.id));
    REALM_BOSSES = [...bosses,...missing].map((b) => ({
      ...b,
      position: { ...(b.position || {}) },
      visual: { ...(b.visual || {}) }
    }));
  }
  return { AVATAR_PRESETS, REALM_BOSSES };
}

const PRESET_ALIAS = {
  goku: 'ren_kai',
  vegeta: 'kael_voss',
  android17: 'mira_sol',
  android18: 'mira_sol',
  piccolo: 'orin_quill',
  frieza: 'vesper_lane'
};

export function getAvatarPreset(id) {
  const key = PRESET_ALIAS[id] || id;
  return AVATAR_PRESETS.find((p) => p.id === key) || AVATAR_PRESETS[0];
}

export function getBoss(id) {
  return REALM_BOSSES.find((b) => b.id === id) || null;
}

export function buildPlayerDef(avatar) {
  const preset = getAvatarPreset(avatar?.presetId || avatar?.id || 'scout');
  return {
    id: 'realm_player',
    castId: preset.id,
    name: avatar?.name || preset.name,
    blurb: preset.blurb,
    visual: {
      ...preset.visual,
      ...(avatar?.visual || {})
    }
  };
}

/** @deprecated use buildPlayerDef */
export function buildPlayerFighterDef(avatar) {
  return buildPlayerDef(avatar);
}

export function getBossDef(boss) {
  const b = typeof boss === 'string' ? getBoss(boss) : boss;
  const title = b.title || b.name || 'Boss';
  const wearer = AVATAR_PRESETS.find((preset) => preset.visual?.glb && preset.visual.glb === b.visual?.glb);
  return {
    id: b.characterId || b.id,
    name: wearer ? `${wearer.name}, ${title}` : title,
    blurb: b.blurb || '',
    visual: { ...(b.visual || getAvatarPreset('grove').visual) }
  };
}

/** Reserved for future Arena Clash merge. */
export function adaptArenaFighterToRealm(_arenaFighter) {
  return null;
}
