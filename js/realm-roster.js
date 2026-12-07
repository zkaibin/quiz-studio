// Realm Quest native characters + bosses (no Arena Clash dependency).
// Future: an adapter can map Arena Clash fighters into buildRealmCharacter kits.

const FALLBACK_PRESETS = [
  {
    id: 'scout',
    name: 'Sky Scout',
    blurb: 'Light build, blue trail aura.',
    visual: {
      hairStyle: 'short', hair: 0x1e293b, skin: 0xe8b896,
      outfit: 0x0284c7, pants: 0x0f172a, boots: 0x0369a1,
      accent: 0x38bdf8, aura: 0x7dd3fc, eyeColor: 0x0f172a, height: 1.7, build: 'athletic'
    }
  },
  {
    id: 'ember',
    name: 'Ember Blade',
    blurb: 'Warm tones and sharp spikes.',
    visual: {
      hairStyle: 'spiky', hair: 0x0f0d0c, skin: 0xe8b070,
      outfit: 0xea580c, pants: 0xc2410c, boots: 0x1e3a8a,
      accent: 0xfbbf24, aura: 0xfb923c, eyeColor: 0x0f172a, height: 1.72, build: 'athletic'
    }
  },
  {
    id: 'lotus',
    name: 'Lotus Spark',
    blurb: 'Mythic reds with a high bun.',
    visual: {
      hairStyle: 'bun', hair: 0xfbbf24, skin: 0xf0c7a0,
      outfit: 0xdc2626, pants: 0x7f1d1d, boots: 0xfbbf24,
      accent: 0xfbbf24, aura: 0xff7043, eyeColor: 0x7f1d1d, height: 1.55, build: 'compact'
    }
  },
  {
    id: 'tide',
    name: 'Tide Walker',
    blurb: 'Cool seafoam kit for lake routes.',
    visual: {
      hairStyle: 'long', hair: 0x5eead4, skin: 0xecc9a8,
      outfit: 0x0d9488, pants: 0x134e4a, boots: 0xf0fdfa,
      accent: 0x99f6e4, aura: 0x2dd4bf, eyeColor: 0x115e59, height: 1.74, build: 'athletic'
    }
  },
  {
    id: 'grove',
    name: 'Grove Warden',
    blurb: 'Tall forest silhouette.',
    visual: {
      hairStyle: 'bald', hair: 0x3f6212, skin: 0xc4a574,
      outfit: 0x166534, pants: 0x14532d, boots: 0xf8fafc,
      accent: 0xa3e635, aura: 0xa3e635, eyeColor: 0x14532d, height: 1.9, build: 'tall'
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
  return AVATAR_PRESETS.find((p) => p.id === id) || AVATAR_PRESETS[0];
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
