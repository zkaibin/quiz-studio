// Realm Quest bosses + avatar presets.
// Original inspired archetypes (not licensed character models). Boss fights can also
// challenge Arena Clash legend echoes already in the project roster.
import { FIGHTERS, fullUnlockedIds } from './arena-roster.js';

export const AVATAR_PRESETS = [
  {
    id: 'scout',
    name: 'Sky Scout',
    blurb: 'Light build, blue trail aura.',
    visual: {
      kit: 'gi', hairStyle: 'gohan', hair: 0x1e293b, skin: 0xe8b896,
      outfit: 0x0284c7, undershirt: 0xf8fafc, pants: 0x0f172a, boots: 0x0369a1,
      accent: 0x38bdf8, aura: 0x7dd3fc, eyeColor: 0x0f172a, height: 1.7, build: 'athletic'
    },
    specials: ['burningattack', 'destructodisc']
  },
  {
    id: 'ember',
    name: 'Ember Blade',
    blurb: 'Warm tones and sharp spikes.',
    visual: {
      kit: 'gi', hairStyle: 'goku', hair: 0x0f0d0c, skin: 0xe8b070,
      outfit: 0xea580c, undershirt: 0x1e3a8a, pants: 0xc2410c, boots: 0x1e3a8a,
      accent: 0xfbbf24, aura: 0xfb923c, eyeColor: 0x0f172a, height: 1.72, build: 'athletic'
    },
    specials: ['kamehameha', 'spiritbomb']
  },
  {
    id: 'lotus',
    name: 'Lotus Spark',
    blurb: 'Mythic reds with golden trim.',
    visual: {
      kit: 'nezha', hairStyle: 'nezha', hair: 0xfbbf24, skin: 0xf0c7a0,
      outfit: 0xdc2626, accent: 0xfbbf24, pants: 0x7f1d1d, boots: 0xfbbf24,
      gold: 0xfbbf24, aura: 0xff7043, eyeColor: 0x7f1d1d, height: 1.55, build: 'compact'
    },
    specials: ['firewheel', 'universering']
  },
  {
    id: 'tide',
    name: 'Tide Walker',
    blurb: 'Cool seafoam kit for lake routes.',
    visual: {
      kit: 'capsule', hairStyle: 'trunks', hair: 0x5eead4, skin: 0xecc9a8,
      outfit: 0x0d9488, pants: 0x134e4a, boots: 0xf0fdfa, accent: 0x99f6e4,
      aura: 0x2dd4bf, eyeColor: 0x115e59, height: 1.74, build: 'athletic'
    },
    specials: ['galickgun', 'bigbang']
  },
  {
    id: 'grove',
    name: 'Grove Warden',
    blurb: 'Tall forest silhouette.',
    visual: {
      kit: 'namekian', hairStyle: 'piccolo', hair: 0x3f6212, skin: 0x4d7c0f,
      outfit: 0x166534, accent: 0xf8fafc, pants: 0x14532d, boots: 0xf8fafc,
      aura: 0xa3e635, eyeColor: 0x14532d, height: 1.9, build: 'tall'
    },
    specials: ['specialbeamcannon', 'hellzonegrenade']
  }
];

/** Biome challenge bosses — legend echoes from Arena Clash roster. */
export const REALM_BOSSES = [
  {
    id: 'city_echo',
    missionId: 'battle_city',
    title: 'City Echo',
    fighterId: 'android18',
    biome: 'city',
    position: { x: 18, z: 8 },
    blurb: 'A precise street champion waits near the plaza towers.',
    xpReward: 80
  },
  {
    id: 'forest_echo',
    missionId: 'battle_forest',
    title: 'Forest Echo',
    fighterId: 'piccolo',
    biome: 'forest',
    position: { x: 78, z: 12 },
    blurb: 'A green mentor spirit guards the deep grove.',
    xpReward: 100
  },
  {
    id: 'peak_echo',
    missionId: 'battle_peak',
    title: 'Peak Echo',
    fighterId: 'goku',
    biome: 'mountain',
    position: { x: 12, z: 92 },
    blurb: 'The mountain shrine answers only to a true challenger.',
    xpReward: 140
  }
];

export function getAvatarPreset(id) {
  return AVATAR_PRESETS.find((p) => p.id === id) || AVATAR_PRESETS[0];
}

export function getBoss(id) {
  return REALM_BOSSES.find((b) => b.id === id) || null;
}

export function bossFighter(boss) {
  return FIGHTERS.find((f) => f.id === boss.fighterId) || FIGHTERS[0];
}

export function buildPlayerFighterDef(avatar) {
  const preset = getAvatarPreset(avatar?.presetId || avatar?.id || 'scout');
  const visual = {
    ...preset.visual,
    ...(avatar?.visual || {})
  };
  const specials = Array.isArray(avatar?.specials) && avatar.specials.length
    ? avatar.specials
    : preset.specials;
  return {
    id: 'realm_player',
    name: avatar?.name || preset.name,
    universe: 'realm',
    tagline: preset.blurb,
    starter: true,
    unlockCost: 0,
    baseSkills: ['punch', 'kick'],
    unlockSkills: ['uppercut', 'dash', 'guard', 'flight', 'powerup'],
    specials,
    visual
  };
}

export function playerUnlockedIds(def) {
  return fullUnlockedIds(def);
}

export function bossUnlockedIds(fighter) {
  return fullUnlockedIds(fighter);
}
