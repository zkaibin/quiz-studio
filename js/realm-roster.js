// Realm Quest native characters + bosses (no Arena Clash dependency).
// Future: an adapter can map Arena Clash fighters into buildRealmCharacter kits.

const FALLBACK_PRESETS = [
  {
    id: 'ren_kai',
    name: 'Ren Kai',
    blurb: 'Hero · spiky-haired kid martial artist. Teal gi, coral wraps, Dawn Form.',
    tag: 'Hero',
    visual: {
      model: 'vrm',
      vrm: 'assets/realm/ren-kai.vrm',
      figure: 'masculine', outfitStyle: 'gi', hairStyle: 'spiky',
      hair: 0x2a2118, skin: 0xf3c7a5, outfit: 0x0f766e, undershirt: 0xf8f1e3,
      pants: 0xf4efe4, boots: 0x3f3a36, gloves: 0xfb7185,
      accent: 0xf5c542, aura: 0x7dd3fc, eyeColor: 0x0f766e, height: 1.62, build: 'athletic'
    }
  },
  {
    id: 'vegeta',
    name: 'Vegeta',
    blurb: 'Anime · proud prince in battle armor + scouter.',
    tag: 'Anime',
    visual: {
      figure: 'masculine', outfitStyle: 'saiyan_armor', hairStyle: 'vegeta_peak',
      hair: 0x0f0d0c, skin: 0xe8b896, outfit: 0x1e3a8a, bodysuit: 0x1e40af,
      pants: 0x1e3a8a, boots: 0xf8fafc, gloves: 0xf8fafc,
      accent: 0xf8fafc, aura: 0x38bdf8, eyeColor: 0x111827, height: 1.68, build: 'athletic',
      features: { scouter: true }
    }
  },
  {
    id: 'android18',
    name: 'Android 18',
    blurb: 'Anime · blonde android beauty in black crop top.',
    tag: 'Anime',
    visual: {
      figure: 'feminine', outfitStyle: 'android18', hairStyle: 'android18_bob',
      hair: 0xf5d76e, skin: 0xf3c6a8, outfit: 0x0f172a, undershirt: 0x0f172a,
      pants: 0x1d4ed8, boots: 0x0f172a, gloves: 0xf3c6a8,
      accent: 0xeab308, aura: 0xfde68a, eyeColor: 0x2563eb, height: 1.68, build: 'athletic',
      features: { glam: true }
    }
  },
  {
    id: 'piccolo',
    name: 'Piccolo',
    blurb: 'Anime · Namekian mentor in purple gi + cape.',
    tag: 'Anime',
    visual: {
      figure: 'masculine', outfitStyle: 'namekian', hairStyle: 'piccolo_antenna',
      hair: 0x4d7c0f, skin: 0x65a30d, outfit: 0x5b21b6, cape: 0xf8fafc,
      pants: 0x4c1d95, boots: 0xf8fafc, gloves: 0xf8fafc,
      accent: 0xf8fafc, aura: 0xa3e635, eyeColor: 0x14532d, height: 1.95, build: 'tall',
      features: { earsPointed: true }
    }
  },
  {
    id: 'frieza',
    name: 'Frieza',
    blurb: 'Anime · final-form emperor with bio-armor.',
    tag: 'Anime',
    visual: {
      figure: 'masculine', outfitStyle: 'frieza', hairStyle: 'frieza_dome',
      hair: 0xf8fafc, skin: 0xf5d0fe, outfit: 0xa855f7,
      pants: 0xe9d5ff, boots: 0xf8fafc, gloves: 0xf8fafc,
      accent: 0xa855f7, aura: 0xc084fc, eyeColor: 0x4c1d95, height: 1.62, build: 'compact',
      features: { cheekMarks: true }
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
  }
];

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
    hpMul: 1,
    visual: {
      hairStyle: 'short', hair: 0xfde68a, skin: 0xf0c7a0,
      outfit: 0x2563eb, pants: 0x1e293b, boots: 0xea580c,
      accent: 0xea580c, aura: 0xf472b6, eyeColor: 0x1d4ed8, height: 1.66, build: 'athletic'
    }
  },
  {
    id: 'forest_echo',
    missionId: 'battle_forest',
    title: 'Verdant Fist',
    characterId: 'verdant_fist',
    biome: 'forest',
    position: { x: 120, z: 30 },
    blurb: 'A green mentor spirit guards the deep grove.',
    xpReward: 100,
    difficulty: 'normal',
    hpMul: 1.1,
    visual: {
      hairStyle: 'bald', hair: 0x3f6212, skin: 0x4d7c0f,
      outfit: 0x5b21b6, pants: 0x4c1d95, boots: 0xf8fafc,
      accent: 0xf8fafc, aura: 0xa3e635, eyeColor: 0x14532d, height: 1.92, build: 'tall'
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
      hairStyle: 'spiky', hair: 0x0f0d0c, skin: 0xe8b070,
      outfit: 0xf97316, pants: 0xea580c, boots: 0x1e3a8a,
      accent: 0x1e3a8a, aura: 0x38bdf8, eyeColor: 0x0f172a, height: 1.78, build: 'athletic'
    }
  }
];

export let AVATAR_PRESETS = FALLBACK_PRESETS.map((p) => ({ ...p, visual: { ...p.visual } }));
export let REALM_BOSSES = FALLBACK_BOSSES.map((b) => ({ ...b, position: { ...b.position }, visual: { ...b.visual } }));

export function hydrateRoster({ avatars, bosses } = {}) {
  if (Array.isArray(avatars) && avatars.length) {
    AVATAR_PRESETS = avatars.map((p) => ({ ...p, visual: { ...p.visual } }));
  }
  if (Array.isArray(bosses) && bosses.length) {
    REALM_BOSSES = bosses.map((b) => ({
      ...b,
      position: { ...(b.position || {}) },
      visual: { ...(b.visual || {}) }
    }));
  }
  return { AVATAR_PRESETS, REALM_BOSSES };
}

export function getAvatarPreset(id) {
  // Old saves: android17 was renamed, and the borrowed hero slot is now Ren Kai.
  const key = id === 'android17' ? 'android18' : id === 'goku' ? 'ren_kai' : id;
  return AVATAR_PRESETS.find((p) => p.id === key) || AVATAR_PRESETS[0];
}

export function getBoss(id) {
  return REALM_BOSSES.find((b) => b.id === id) || null;
}

export function buildPlayerDef(avatar) {
  const preset = getAvatarPreset(avatar?.presetId || avatar?.id || 'scout');
  return {
    id: 'realm_player',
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
  return {
    id: b.characterId || b.id,
    name: b.title || b.name || 'Boss',
    blurb: b.blurb || '',
    visual: { ...(b.visual || getAvatarPreset('grove').visual) }
  };
}

/** Reserved for future Arena Clash merge. */
export function adaptArenaFighterToRealm(_arenaFighter) {
  return null;
}
