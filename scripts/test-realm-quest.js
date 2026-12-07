// Smoke checks for Realm Quest data modules (no WebGL).
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

async function main() {
  const progress = await import('../js/realm-progress.js');
  const missions = await import('../js/realm-missions.js');
  const roster = await import('../js/realm-roster.js');
  const world = await import('../js/realm-world.js');

  const blank = progress.loadProgress();
  assert(blank.xp === 0 || blank.xp >= 0, 'progress loads');
  const leveled = progress.levelFromXp(250);
  assert(leveled.level >= 2, 'xp levels up');

  assert(missions.MISSIONS.length >= 7, 'mission chain length');
  assert(missions.getMission('plaza_briefing').kind === 'talk', 'first mission talk');
  assert(missions.getMission('battle_peak').kind === 'battle', 'final mission battle');

  assert(roster.AVATAR_PRESETS.length >= 5, 'avatar presets');
  const def = roster.buildPlayerFighterDef({ presetId: 'ember', name: 'Test' });
  assert(def.specials.length === 2, 'player specials');
  assert(roster.REALM_BOSSES.length === 3, 'three bosses');
  assert(roster.bossFighter(roster.REALM_BOSSES[0]).id, 'boss maps to arena fighter');

  const h0 = world.sampleHeight(0, 0);
  const hM = world.sampleHeight(10, 90);
  const hL = world.sampleHeight(-60, 0);
  assert(Number.isFinite(h0) && Number.isFinite(hM) && Number.isFinite(hL), 'heights finite');
  assert(hM > h0, 'mountains higher than plaza');
  assert(hL < h0, 'lake lower than plaza');
  assert(world.dominantBiome(0, 0) === 'city', 'plaza is city');
  assert(world.dominantBiome(70, 10) === 'forest', 'east forest');
  assert(world.dominantBiome(10, 90) === 'mountain', 'north mountain');

  console.log('realm-quest smoke OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
