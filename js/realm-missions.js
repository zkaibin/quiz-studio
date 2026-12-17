// Mission catalog — prefers data/realm/missions.json via content pack hydration.

const FALLBACK_MISSIONS = [
  {
    id: 'plaza_briefing',
    title: 'Plaza Briefing',
    summary: 'Walk ahead to the Realm Guide and say hello.',
    kind: 'talk',
    targetId: 'guide',
    biome: 'city',
    xp: 25,
    unlocks: 'battle_city'
  },
  {
    id: 'battle_city',
    title: 'Street Phantom Duel',
    summary: 'Duel Street Phantom by the pink beam. Press J to punch.',
    kind: 'battle',
    bossId: 'city_echo',
    biome: 'city',
    xp: 80,
    unlocks: 'forest_relics'
  },
  {
    id: 'forest_relics',
    title: 'Forest Relics',
    summary: 'Follow the arrow and collect 3 glowing relics in the forest.',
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

// Upgrade cached content packs and completed saves without resetting the first seven missions.
const chapter = [
  {
    "id": "bell_rumor",
    "title": "The Silent Bell",
    "summary": "Find Sora on the capital avenue.",
    "kind": "story",
    "xp": 20,
    "unlocks": "bell_jewel"
  },
  {
    "id": "bell_jewel",
    "title": "Voice in the Stone",
    "summary": "Read the crystal chest at Echo Hollow.",
    "kind": "story",
    "xp": 30,
    "unlocks": "bell_keeper"
  },
  {
    "id": "bell_keeper",
    "title": "Lantern Song",
    "summary": "Ask Lian at Lantern Pier about the jewel.",
    "kind": "story",
    "xp": 35,
    "unlocks": "bell_ring"
  },
  {
    "id": "bell_ring",
    "title": "The Mountain Answers",
    "summary": "Sound the bell at the mountain shrine.",
    "kind": "story",
    "xp": 60,
    "unlocks": null,
    "targetId": "mountain_shrine"
  }
];
const tideChapter=[
  {
    "id": "tide_signal",
    "title": "The Second Echo",
    "summary": "Find Nori on the western dock.",
    "kind": "story",
    "xp": 25,
    "unlocks": "tide_duel"
  },
  {
    "id": "tide_duel",
    "title": "Keeper of the Current",
    "summary": "Face the Tide Warden at the mountain shrine.",
    "kind": "story",
    "bossId": "tide_warden",
    "xp": 160,
    "unlocks": "tide_home"
  },
  {
    "id": "tide_home",
    "title": "Light the Way Home",
    "summary": "Bring the last note to Lian at Lantern Pier.",
    "kind": "story",
    "xp": 40,
    "unlocks": null
  }
];
const quayChapter=[
  {
    "id": "quay_log",
    "title": "The Missing Fleet",
    "summary": "Take the ferry in Missions and read the log on the Coral Quay landing.",
    "kind": "story",
    "xp": 25,
    "unlocks": "quay_signal"
  },
  {
    "id": "quay_signal",
    "title": "Under the Lantern",
    "summary": "Restore the beacon in the Tide Vault. Check the signal at the lighthouse door.",
    "kind": "story",
    "xp": 45,
    "unlocks": "quay_duel"
  },
  {
    "id": "quay_duel",
    "title": "Break the Blockade",
    "summary": "Challenge the Gale Captain on the Coral Quay landing.",
    "kind": "story",
    "bossId": "gale_captain",
    "xp": 180,
    "unlocks": null
  }
];
function campaign(list) {
  const result=list.map(m=>({...m}));
  const peak=result.find(m=>m.id==='battle_peak');
  if (peak && !result.some(m=>m.id==='bell_rumor')) {
    peak.unlocks=chapter[0].id;
    result.push(...chapter.map(m=>({...m})));
  }
  const bell=result.find(m=>m.id==='bell_ring');
  if(bell && !result.some(m=>m.id==='tide_signal')) {
    bell.unlocks='tide_signal';
    result.push(...tideChapter.map(m=>({...m})));
  }
  const home=result.find(m=>m.id==='tide_home');
  if(home && !result.some(m=>m.id==='quay_log')) {
    home.unlocks='quay_log';
    result.push(...quayChapter.map(m=>({...m})));
  }
  return result;
}
export let MISSIONS = campaign(FALLBACK_MISSIONS);

export function hydrateMissions(packMissions) {
  if (Array.isArray(packMissions) && packMissions.length) {
    MISSIONS = campaign(packMissions);
  }
  return MISSIONS;
}

export function getMission(id) {
  return MISSIONS.find((m) => m.id === id) || null;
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

// Derive the cursor from earned completions, including saves from older builds.
export function resumeCampaign(progress) {
  const activeMissionId = nextMissionId(progress);
  const collect = MISSIONS.find(m => m.kind === 'collect');
  const relics = collect && progress.flags.clearingDone
    ? collect.collectNeed : Math.min(progress.relics, collect?.collectNeed ?? 0);
  return { ...progress, activeMissionId, relics };
}

export function canDuel(progress, bossId) {
  const m = MISSIONS.find(item => item.bossId === bossId);
  return !!m && (progress.activeMissionId === m.id || progress.completedMissions.includes(m.id));
}

export function finishMission(progress, mission) {
  if (!mission || mission.id !== progress.activeMissionId || mission.id !== nextMissionId(progress)) return progress;
  if (mission.kind === 'collect' && progress.relics < mission.collectNeed) return progress;
  const completedMissions = [...progress.completedMissions, mission.id];
  return resumeCampaign({ ...progress, completedMissions, xp: progress.xp + mission.xp });
}

export function pickRelic(progress, id) {
  const mission = getMission(progress.activeMissionId);
  const ids = Array.isArray(progress.flags.relicIds) ? progress.flags.relicIds : [];
  if (!id || mission?.kind !== 'collect' || ids.includes(id) || progress.relics >= mission.collectNeed) return progress;
  return { ...progress, relics: progress.relics + 1,
    flags: { ...progress.flags, relicIds: [...ids, id] } };
}
