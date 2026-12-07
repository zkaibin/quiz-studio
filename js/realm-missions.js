// Mission catalog — prefers data/realm/missions.json via content pack hydration.

const FALLBACK_MISSIONS = [
  {
    id: 'plaza_briefing',
    title: 'Plaza Briefing',
    summary: 'Meet the realm guide in the city plaza and accept your first path.',
    kind: 'talk',
    targetId: 'guide',
    biome: 'city',
    xp: 25,
    unlocks: 'forest_relics'
  },
  {
    id: 'forest_relics',
    title: 'Forest Relics',
    summary: 'Find 3 glowing relics hidden among the eastern trees.',
    kind: 'collect',
    collectKey: 'relics',
    collectNeed: 3,
    biome: 'forest',
    xp: 45,
    unlocks: 'lake_crossing'
  },
  {
    id: 'lake_crossing',
    title: 'Lake Crossing',
    summary: 'Reach the western lake dock and ring the ferry bell.',
    kind: 'reach',
    targetId: 'lake_dock',
    biome: 'lake',
    xp: 40,
    unlocks: 'mountain_ascent'
  },
  {
    id: 'mountain_ascent',
    title: 'Mountain Ascent',
    summary: 'Follow the golden beacon north to the mountain shrine.',
    kind: 'reach',
    targetId: 'mountain_shrine',
    biome: 'mountain',
    xp: 55,
    unlocks: 'battle_city'
  },
  {
    id: 'battle_city',
    title: 'Street Phantom Duel',
    summary: 'Defeat Street Phantom near the plaza towers.',
    kind: 'battle',
    bossId: 'city_echo',
    biome: 'city',
    xp: 80,
    unlocks: 'battle_forest'
  },
  {
    id: 'battle_forest',
    title: 'Verdant Fist Duel',
    summary: 'Challenge Verdant Fist in the deep grove.',
    kind: 'battle',
    bossId: 'forest_echo',
    biome: 'forest',
    xp: 100,
    unlocks: 'battle_peak'
  },
  {
    id: 'battle_peak',
    title: 'Peak Sovereign Duel',
    summary: 'Win the final mountain shrine battle against Peak Sovereign.',
    kind: 'battle',
    bossId: 'peak_echo',
    biome: 'mountain',
    xp: 140,
    unlocks: null
  }
];

export let MISSIONS = FALLBACK_MISSIONS.map((m) => ({ ...m }));

export function hydrateMissions(packMissions) {
  if (Array.isArray(packMissions) && packMissions.length) {
    MISSIONS = packMissions.map((m) => ({ ...m }));
  }
  return MISSIONS;
}

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) || MISSIONS[0];
}

export function nextMissionId(progress) {
  for (const mission of MISSIONS) {
    if (!progress.completedMissions.includes(mission.id)) return mission.id;
  }
  return null;
}

export function missionStatus(progress, mission) {
  if (progress.completedMissions.includes(mission.id)) return 'done';
  if (progress.activeMissionId === mission.id) return 'active';
  const idx = MISSIONS.findIndex((m) => m.id === mission.id);
  const activeIdx = MISSIONS.findIndex((m) => m.id === progress.activeMissionId);
  if (idx < activeIdx || progress.completedMissions.includes(MISSIONS[Math.max(0, idx - 1)]?.id)) {
    return 'locked';
  }
  return idx === 0 ? 'active' : 'locked';
}
