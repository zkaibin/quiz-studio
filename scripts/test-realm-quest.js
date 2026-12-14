// Smoke checks for Realm Quest data + scalable kernel (no WebGL).
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

async function main() {
  const progress = await import('../js/realm-progress.js');
  const missions = await import('../js/realm-missions.js');
  const roster = await import('../js/realm-roster.js');
  const world = await import('../js/realm-world.js');
  const config = await import('../js/realm/config.js');
  const events = await import('../js/realm/events.js');
  const entities = await import('../js/realm/entities.js');
  const chunks = await import('../js/realm/chunks.js');
  const net = await import('../js/realm/net.js');
  const fs = await import('node:fs/promises');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');

  const blank = progress.loadProgress();
  assert(blank.schemaVersion >= 1, 'progress schema versioned');
  assert(typeof blank.playerId === 'string' && blank.playerId.length > 3, 'stable player id');
  assert(Array.isArray(blank.inventory), 'inventory slot ready');
  const leveled = progress.levelFromXp(250);
  assert(leveled.level >= 2, 'xp levels up');
  const envelope = progress.exportProgressEnvelope(blank);
  assert(envelope.schemaVersion === blank.schemaVersion, 'cloud export envelope');

  assert(missions.MISSIONS.length >= 7, 'mission chain length');
  assert(missions.getMission('plaza_briefing').kind === 'talk', 'first mission talk');
  assert(missions.getMission('battle_peak').kind === 'battle', 'final mission battle');

  assert(roster.AVATAR_PRESETS.length >= 10, 'avatar presets include anime + base');
  const males = roster.AVATAR_PRESETS.filter((p) => p.visual?.figure === 'masculine');
  const females = roster.AVATAR_PRESETS.filter((p) => p.visual?.figure === 'feminine');
  assert(males.length >= 2, 'at least two masculine avatar presets');
  assert(females.length >= 2, 'at least two feminine avatar presets');
  const ren = roster.getAvatarPreset('ren_kai');
  assert(ren?.name === 'Ren Kai' && ren.visual?.model === 'vrm', 'ren kai is the vrm hero');
  assert(roster.getAvatarPreset('goku')?.id === 'ren_kai', 'old goku id maps to ren kai');
  assert(!/goku|saiyan|super/i.test(`${ren.name} ${ren.blurb}`), 'hero copy is original');
  assert(ren.visual.outfit !== 0xea580c && ren.visual.undershirt !== 0x1d4ed8, 'hero is not an orange gi with a blue undershirt');
  assert(roster.getAvatarPreset('vegeta')?.id === 'kael_voss', 'old vegeta id maps to kael');
  assert(roster.getAvatarPreset('android18')?.name === 'Mira Sol', 'android 18 id maps to mira');
  assert(roster.getAvatarPreset('piccolo')?.name === 'Orin Quill', 'piccolo id maps to orin');
  assert(roster.getAvatarPreset('frieza')?.name === 'Vesper Lane', 'frieza id maps to vesper');
  assert(roster.getAvatarPreset('kael_voss')?.visual?.model === 'vrm', 'rival is a vrm');
  assert(roster.getAvatarPreset('scout')?.tag === 'Base', 'base presets kept as fallback');
  const def = roster.buildPlayerDef({ presetId: 'ember', name: 'Test' });
  assert(def.visual && def.name === 'Test', 'player def visual');
  assert(def.visual.figure === 'masculine', 'ember is masculine');
  assert(roster.buildPlayerDef({ presetId: 'lotus' }).visual.figure === 'feminine', 'lotus is feminine');
  assert(roster.REALM_BOSSES.length === 3, 'three bosses');
  const bossDef = roster.getBossDef(roster.REALM_BOSSES[0]);
  assert(bossDef.visual && bossDef.name, 'native boss def');
  assert(bossDef.name.includes('Mira Sol'), `street phantom hud names Mira Sol (${bossDef.name})`);
  assert(Number(roster.REALM_BOSSES[0].hpMul) < 1, 'street phantom has less hp than the hero');
  assert(Number(roster.REALM_BOSSES[2].hpMul) > 1, 'final boss hpMul tunable');
  assert(!Object.prototype.hasOwnProperty.call(roster.REALM_BOSSES[0], 'fighterId')
    || !roster.REALM_BOSSES[0].fighterId, 'bosses are not arena fighter ids');

  const character = await import('../js/realm-character.js');
  // three.js import may load in node; only check export shape if available
  assert(typeof character.buildRealmCharacter === 'function', 'character builder export');

  const combat = await import('../js/realm-combat.js');
  assert(typeof combat.createCombatant === 'function', 'native combat export');
  assert(typeof combat.updateCombatant === 'function', 'combat update export');

  const h0 = world.sampleHeight(0, 0);
  const hM = world.sampleHeight(40, 220);
  const hSea = world.sampleHeight(0, -350);
  assert(Number.isFinite(h0) && Number.isFinite(hM) && Number.isFinite(hSea), 'heights finite');
  assert(hM > h0, 'mountains higher than plaza');
  assert(hSea < h0, 'deep ocean lower than plaza');
  assert(world.dominantBiome(0, 0) === 'city', 'plaza is city');
  assert(world.dominantBiome(120, 30) === 'forest', 'forest belt near relics');
  assert(world.dominantBiome(18, 92) === 'mountain', 'northern range');
  assert(world.dominantBiome(-32, 42) === 'lake', 'lake basin');
  assert(world.dominantBiome(72, 28) === 'forest' || world.sampleBiomes(72, 28).forest > 0.2, 'forest near relics');
  const { PLANET_META } = world;
  assert(PLANET_META.earthScale === 0.01, 'mini terra is 1/100 earth');
  assert(PLANET_META.size >= 600, 'large playable planet surface');

  const google = await import('../js/realm-google-tiles.js');
  assert(typeof google.resolveGoogleMapsKey === 'function', 'google tiles helper');
  assert(google.resolveGoogleMapsKey('') === '', 'empty key without param');

  const threeLive = await import('../js/realm-three-live.js');
  const kits = threeLive.getThreeLiveKits();
  assert(kits && kits.Architecture?.WallGeometry, 'three-live Architecture kit');
  assert(kits.Industrial?.StorageTankGeometry, 'three-live Industrial kit');
  const sampleBld = threeLive.buildKitBuilding({ width: 8, depth: 6, height: 10, roofStyle: 'gable' });
  assert(sampleBld && sampleBld.children.length >= 5, 'kit building assembly');
  assert(threeLive.buildIndustrialYard()?.children.length >= 3, 'industrial yard assembly');

  const minimap = await import('../js/realm-minimap.js');
  assert(typeof minimap.createMinimap === 'function', 'minimap factory');
  const destGuide = minimap.resolveMissionDestination(
    { targetId: 'guide', title: 'Plaza Briefing' },
    {
      markers: {
        guide: { position: { x: 2, z: 4 }, userData: { label: 'Realm Guide' } }
      }
    }
  );
  assert(destGuide && destGuide.x === 2 && destGuide.label === 'Realm Guide', 'mission dest from marker');
  const destBoss = minimap.resolveMissionDestination(
    { bossId: 'city_echo', kind: 'battle' },
    {
      markers: {
        boss_city: { position: { x: 24, z: 12 }, userData: { bossId: 'city_echo', label: 'Street Phantom' } }
      }
    }
  );
  assert(destBoss && destBoss.x === 24, 'boss mission dest');
  const destRelics = minimap.resolveMissionDestination(
    { kind: 'collect', collectNeed: 3 },
    {
      markers: {},
      relics: [
        { position: { x: 10, z: 20 }, userData: { taken: false } },
        { position: { x: 30, z: 40 }, userData: { taken: false } },
        { position: { x: 50, z: 0 }, userData: { taken: true } }
      ]
    }
  );
  assert(destRelics && destRelics.x === 20 && destRelics.z === 30, 'collect dest is stable cluster center');

  const zoomLock = await import('../js/realm-browser-zoom.js');
  assert(typeof zoomLock.lockBrowserZoom === 'function', 'browser zoom lock export');
  assert(typeof zoomLock.hardenPlaySurface === 'function', 'play surface harden export');
  assert(typeof zoomLock.resetLayoutScale === 'function', 'zoom reset export');
  {
    const css = await fs.readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'css', 'realm-adventure.css'), 'utf8');
    assert(css.includes('-webkit-touch-callout: none'), 'css disables iOS touch callout');
    assert(css.includes('-webkit-user-select: none'), 'css disables selection on play surface');
    assert(css.includes('@media (orientation: landscape)'), 'landscape waypoint placement media query');
    assert(/orientation:\s*landscape[\s\S]*?\.waypoint-hud[\s\S]*?bottom:\s*auto/.test(css),
      'landscape moves waypoint off mid-screen avatar');
    assert(/\.explore-hud[\s\S]*?rgba\(\s*8,\s*18,\s*26,\s*\.28\s*\)/.test(css),
      'explore hud uses transparent banner background');
    assert(css.includes('@media (max-width: 480px)'), 'narrow layout uses a viewport width query');
    assert(css.includes('z-index: 60'), 'lesson banner stays above the missions buttons');
    assert(css.includes('z-index: 80'), 'avatar picker sits above the lesson banner');
    assert(css.includes('z-index: 500'), 'toasts sit above the tutorial banner');
    assert(css.includes('max-width: 700px'), 'narrow layout includes a 700px viewport');
    assert(css.includes('realm-adventure.css?v=') || (await fs.readFile(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'realm-adventure.html'), 'utf8')).includes('realm-adventure.css?v='), 'stylesheet link is cache-busted');
  }
  {
    const fakeEl = { style: {}, draggable: true };
    zoomLock.hardenPlaySurface(fakeEl);
    assert(fakeEl.style.touchAction === 'none', 'harden sets touch-action');
    assert(fakeEl.style.webkitTouchCallout === 'none', 'harden disables touch callout');
    assert(fakeEl.style.userSelect === 'none', 'harden disables user-select');
    assert(fakeEl.draggable === false, 'harden clears draggable');
  }

  // Camera-view-up: map matches 3D screen left/right (default yaw=π looks +Z)
  {
    assert(typeof minimap.viewBasis === 'function', 'viewBasis export');
    assert(typeof minimap.viewBearing === 'function', 'viewBearing export');
    const basis = minimap.viewBasis(Math.PI);
    assert(Math.abs(basis.fz - 1) < 1e-9 && Math.abs(basis.fx) < 1e-9, 'default view forward is +Z');
    assert(Math.abs(basis.rx + 1) < 1e-9 && Math.abs(basis.rz) < 1e-9, 'default view right is -X');

    // Facing world +X is SCREEN LEFT when looking +Z — chevron must point left (not right)
    const faceEast = minimap.viewBearing(Math.sin(Math.PI / 2), Math.cos(Math.PI / 2), Math.PI);
    assert(faceEast < -1, 'avatar facing +X chevron points screen-left');
    const faceWest = minimap.viewBearing(Math.sin(-Math.PI / 2), Math.cos(-Math.PI / 2), Math.PI);
    assert(faceWest > 1, 'avatar facing -X chevron points screen-right');
    // Goal to the screen-left of the player (+X) → arrow left, independent of avatar facing
    const goalLeft = minimap.viewBearing(40, 0, Math.PI);
    assert(goalLeft < -1, 'goal to +X bears screen-left');
    const goalAhead = minimap.viewBearing(0, 40, Math.PI);
    assert(Math.abs(goalAhead) < 0.05, 'goal ahead bears ~0');

    const fakeCanvas = {
      getContext: () => ({
        setTransform() {}, clearRect() {}, beginPath() {}, fill() {}, stroke() {},
        moveTo() {}, lineTo() {}, arc() {}, ellipse() {}, roundRect() {}, rect() {},
        save() {}, restore() {}, translate() {}, rotate() {}, closePath() {},
        fillText() {}, setLineDash() {}
      }),
      clientWidth: 100, clientHeight: 100, width: 100, height: 100,
      style: {},
      addEventListener() {}, removeEventListener() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 })
    };
    const mm = minimap.createMinimap(fakeCanvas, {
      worldSize: 800,
      viewRadius: 100,
      getPlayer: () => ({ x: 0, z: 0 }),
      getYaw: () => Math.PI,
      getFacing: () => 0,
      getDestination: () => ({ x: 0, z: 40, label: 'ahead' })
    });
    const ahead = mm.worldFromEvent({ clientX: 50, clientY: 20 });
    assert(ahead && ahead.z > 5, 'minimap tap above center goes camera-forward (+Z)');
    // Screen-right is camRight = -X when looking +Z — must NOT mirror the 3D view
    const screenRight = mm.worldFromEvent({ clientX: 80, clientY: 50 });
    assert(screenRight && screenRight.x < -5, 'minimap tap right goes screen-right (-X)');
    const screenLeft = mm.worldFromEvent({ clientX: 20, clientY: 50 });
    assert(screenLeft && screenLeft.x > 5, 'minimap tap left goes screen-left (+X)');
    // Avatar facing must not flip land/map axes (only the chevron rotates)
    const mm2 = minimap.createMinimap(fakeCanvas, {
      worldSize: 800,
      viewRadius: 100,
      getPlayer: () => ({ x: 0, z: 0 }),
      getYaw: () => Math.PI,
      getFacing: () => -Math.PI / 2,
      getDestination: () => null
    });
    const left2 = mm2.worldFromEvent({ clientX: 20, clientY: 50 });
    assert(Math.abs(left2.x - screenLeft.x) < 0.01 && Math.abs(left2.z - screenLeft.z) < 0.01,
      'minimap world mapping independent of avatar facing');
  }

  const walker = character.buildRealmCharacter({ visual: { height: 1.7, figure: 'masculine' } });
  assert(walker.figure === 'masculine', 'builder records masculine figure');
  const neck = walker.root.getObjectByName('neck');
  assert(neck, 'avatar has an explicit neck mesh');
  assert(neck.position.y < -0.15, 'neck hangs below the head (visible gap above torso)');
  assert(walker.bones.head.position.y > 0.72 && walker.bones.head.position.y < 0.9,
    'head sits above collar with a short neck (not giraffe)');
  assert(neck.geometry.parameters.height >= 0.13 && neck.geometry.parameters.height <= 0.2,
    'neck length is short but clearly visible');
  assert(neck.geometry.parameters.radiusBottom > 0.08, 'neck is thick enough to read');
  assert(walker.root.getObjectByName('neck_base'), 'soft neck base joins collar');
  const chest = walker.root.getObjectByName('chest');
  const chestTop = chest.position.y
    + (chest.geometry.parameters.length * 0.5 + chest.geometry.parameters.radius) * 0.88;
  const neckBottom = walker.bones.head.position.y + neck.position.y
    - neck.geometry.parameters.height * 0.5;
  assert(neckBottom <= chestTop + 0.02, 'neck overlaps collar (no floating-head gap)');
  const sampleMat = walker.root.getObjectByName('chest')?.material;
  assert(sampleMat && sampleMat.type === 'MeshToonMaterial', 'cartoon MeshToonMaterial on body');
  assert(sampleMat.gradientMap, 'toon material uses stepped gradientMap');
  walker.animate(0.05, {
    moving: true, sprint: false, moveSpeed: 0.7, horizSpeed: 7.5,
    stridePhase: 1.2, airborne: false, flying: false
  });
  assert(Math.abs(walker.bones.leftLeg.leg.rotation.x) > 0.15
    || Math.abs(walker.bones.leftLeg.thigh.rotation.x) > 0.2, 'walk gait swings legs');
  walker.animate(0.05, {
    moving: true, sprint: true, moveSpeed: 1, horizSpeed: 16,
    stridePhase: 2.4, airborne: false, flying: false
  });
  assert(Math.abs(walker.bones.leftLeg.thigh.rotation.x) > 0.25, 'run gait larger swing');
  const heroine = character.buildRealmCharacter({
    visual: { figure: 'feminine', hairStyle: 'ponytail', height: 1.65 }
  });
  assert(heroine.figure === 'feminine', 'builder records feminine figure');
  assert(heroine.root.getObjectByName('skirt') || heroine.root.getObjectByName('bust'),
    'feminine kit has distinct silhouette meshes');
  assert(walker.root.getObjectByName('vest') || walker.root.getObjectByName('collar_ring'),
    'masculine kit has distinct silhouette meshes');
  assert(heroine.root.getObjectByName('eye_0') && walker.root.getObjectByName('nose'),
    'faces include eyes and nose detail');
  assert(heroine.root.getObjectByName('neck'), 'feminine avatar also has a neck');
  assert(walker.root.getObjectByName('skull_outline') || walker.root.getObjectByName('chest_outline'),
    'cartoon outline hulls present');

  const heroMesh = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'ren_kai' }));
  assert(heroMesh.kind === 'realm', 'ren kai mesh fallback stays procedural');
  assert(heroMesh.root.getObjectByName('spike_0'), 'fallback uses the original spiky hair');
  assert(!heroMesh.root.getObjectByName('goku_spike_0'), 'fallback does not build the old spike kit');
  heroMesh.animate(0.05, {
    moving: true, sprint: false, moveSpeed: 0.7, horizSpeed: 7.5,
    stridePhase: 1.0, airborne: false, flying: false
  });
  assert(Math.abs(heroMesh.bones.leftLeg.thigh.rotation.x) > 0.15, 'hero fallback keeps walk controls');
  const oldSave = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'goku' }));
  assert(oldSave.kind === 'realm' && oldSave.root.getObjectByName('spike_0'), 'goku save falls back to ren kai mesh');
  const rival = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'kael_voss' }));
  assert(rival.kind === 'realm' && rival.root.getObjectByName('neck'), 'rival mesh fallback still has a body');
  const mira = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'mira_sol' }));
  assert(mira.figure === 'feminine', 'mira is feminine');
  assert(mira.root.getObjectByName('bust') || mira.root.getObjectByName('skirt'),
    'mira fallback keeps a feminine silhouette');
  const mentor = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'orin_quill' }));
  assert(mentor.root.getObjectByName('neck'), 'mentor fallback has a neck');
  const villain = character.buildRealmCharacter(roster.buildPlayerDef({ presetId: 'vesper_lane' }));
  assert(villain.figure === 'feminine' && villain.root.getObjectByName('neck'), 'vesper fallback is a person');

  // Kernel: config / events / entities / chunks / net
  const cfg = config.createRealmConfig({ netMode: 'solo', streamRadiusChunks: 1 });
  assert(cfg.features.chunkStreaming === true, 'chunk streaming flagged');
  assert(cfg.maxPlayersPerShard >= 8, 'shard capacity reserved');

  const bus = events.createEventBus();
  let saw = 0;
  bus.on(events.RealmEvents.READY, () => { saw += 1; });
  bus.emit(events.RealmEvents.READY, {});
  assert(saw === 1, 'event bus delivers');

  const registry = entities.createEntityRegistry();
  const player = entities.makePlayerEntity({
    id: 'local_player',
    transform: entities.transformComponent(1, 0, 2),
    local: true
  });
  registry.add(player);
  assert(registry.withTag('local').length === 1, 'local player tagged');
  assert(registry.serialize().length === 1, 'entity serialize');

  const streamer = chunks.createChunkStreamer({ chunkSize: 64, radius: 1 });
  const first = streamer.setFocus(0, 0);
  assert(first.entered.length === 9, '3x3 chunk interest at radius 1');
  const moved = streamer.setFocus(70, 0);
  assert(moved.entered.length > 0 && moved.left.length > 0, 'chunk streaming enter/leave');

  let netEvents = 0;
  const session = net.createSoloNetAdapter({
    playerId: 'test_player',
    onEvent: () => { netEvents += 1; }
  });
  await session.connect();
  session.sendIntent({ type: 'move', transform: { x: 10, y: 0, z: 4, yaw: 0 }, moving: true });
  const snap = session.getSnapshot();
  assert(snap.mode === 'solo' && snap.status === 'ready', 'solo net ready');
  assert(snap.self.transform.x === 10, 'solo net applies move intent');
  assert(netEvents > 0, 'net emits events');
  session.disconnect();

  // Content files exist and are schema-versioned
  const root = path.dirname(fileURLToPath(import.meta.url));
  const dataDir = path.join(root, '../data/realm');
  for (const file of ['manifest.json', 'world.json', 'missions.json', 'avatars.json', 'bosses.json']) {
    const raw = JSON.parse(await fs.readFile(path.join(dataDir, file), 'utf8'));
    assert((raw.schemaVersion | 0) >= 1 || (raw.manifest?.schemaVersion | 0) >= 1 || file === 'manifest.json', `${file} readable`);
    if (file === 'manifest.json') assert(raw.schemaVersion >= 1, 'manifest schema');
    if (file === 'missions.json') assert(raw.missions.length >= 7, 'missions json count');
    if (file === 'avatars.json') {
      assert(raw.presets.length >= 10, 'avatars json count');
      assert(raw.presets.some((p) => p.visual?.figure === 'masculine'), 'json has masculine preset');
      assert(raw.presets.some((p) => p.visual?.figure === 'feminine'), 'json has feminine preset');
      assert(raw.presets.some((p) => p.id === 'ren_kai' && p.visual?.model === 'vrm'), 'json has ren kai vrm preset');
      assert(!raw.presets.some((p) => p.id === 'goku'), 'json no longer has a goku preset');
      assert(!/goku|saiyan|kame/i.test(JSON.stringify(raw.presets[0])), 'first preset has no borrowed marks');
      assert(raw.presets.some((p) => p.id === 'scout' && p.tag === 'Base'), 'json keeps base fallback');
    }
    if (file === 'bosses.json') assert(raw.bosses.length === 3, 'bosses json count');
    if (file === 'world.json') {
      assert(raw.chunkSize > 0 && raw.markers.length >= 6, 'world json streaming fields');
      const lakeDock = raw.markers.find((m) => m.id === 'lake_dock');
      const shrine = raw.markers.find((m) => m.id === 'mountain_shrine');
      assert(lakeDock && Math.hypot(lakeDock.x, lakeDock.z) < 60, 'lake dock within easy reach of spawn');
      assert(shrine && Math.hypot(shrine.x, shrine.z) < 120, 'mountain shrine within easier reach');
    }
  }

  // Hydration path
  const packAvatars = JSON.parse(await fs.readFile(path.join(dataDir, 'avatars.json'), 'utf8'));
  const packBosses = JSON.parse(await fs.readFile(path.join(dataDir, 'bosses.json'), 'utf8'));
  const packMissions = JSON.parse(await fs.readFile(path.join(dataDir, 'missions.json'), 'utf8'));
  missions.hydrateMissions(packMissions.missions);
  roster.hydrateRoster({
    avatars: packAvatars.presets.map((p) => ({
      ...p,
      visual: Object.fromEntries(Object.entries(p.visual).map(([k, v]) => {
        if (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
          return [k, parseInt(v.replace('#', ''), 16)];
        }
        return [k, v];
      }))
    })),
    bosses: packBosses.bosses
  });
  assert(missions.MISSIONS[0].id === 'plaza_briefing', 'hydrate missions');
  assert(roster.getAvatarPreset('tide').name.includes('Tide'), 'hydrate avatars');

  const { LOCOMOTION, frameDelta, createExplorer, substepSimulation } = await import('../js/realm-explore.js');
  const { aimAssist } = await import('../js/realm-aim.js');
  assert(LOCOMOTION.RUN_SPEED >= 6 && LOCOMOTION.RUN_SPEED <= 10, 'run speed is 6-10 U/s');
  assert(LOCOMOTION.WALK_SPEED > 2 && LOCOMOTION.WALK_SPEED < LOCOMOTION.RUN_SPEED, 'walk is slower than run');
  assert(LOCOMOTION.FLY_CRUISE >= 12 && LOCOMOTION.FLY_CRUISE <= 15, 'flight cruise is 12-15 U/s');
  assert(LOCOMOTION.FLY_BOOST > LOCOMOTION.FLY_CRUISE && LOCOMOTION.FLY_BOOST <= 22, 'flight boost stays modest');
  assert(frameDelta(0, 400) > 0.25, 'a slow frame keeps most of its delta');
  assert(frameDelta(0, 5000) === LOCOMOTION.MAX_FRAME_DT, 'huge hitches are clamped');
  let travelled = 0;
  const step = 1 / 30;
  for (let t = 0; t < 1 - 1e-6; t += step) travelled += LOCOMOTION.RUN_SPEED * Math.min(step, 1 - t);
  assert(Math.abs(travelled - LOCOMOTION.RUN_SPEED) < 0.35, 'run speed integrates over a second');

  const aimed = aimAssist({
    x: 0, z: 0, yaw: 0,
    targets: [{ x: 1, z: 3 }, { x: 12, z: 0 }]
  });
  assert(aimed && Math.abs(aimed.z - 3) < 0.01, 'aim assist picks the dummy ahead');
  const behind = aimAssist({
    x: 0, z: 0, yaw: 0,
    targets: [{ x: 0, z: -3 }]
  });
  assert(!behind, 'aim assist ignores targets behind');

  const worldPack = JSON.parse(await fs.readFile(path.join(dataDir, 'world.json'), 'utf8'));
  const guide = worldPack.markers.find((m) => m.id === 'guide');
  const phantom = worldPack.markers.find((m) => m.id === 'boss_city');
  assert(guide && phantom, 'guide and street phantom markers');
  assert(Math.hypot(guide.x - phantom.x, guide.z - phantom.z) <= 15, 'street phantom is within 15u of the guide');
  const { PLAY_RADIUS } = world;
  assert(PLAY_RADIUS >= 110 && PLAY_RADIUS <= 160, 'play radius hides the sea rim');
  assert(Math.hypot(phantom.x, phantom.z) < PLAY_RADIUS, 'phantom is inside the play radius');

  const { exploreStart, tutorialSkipped, tutorialStep, nextTutorialStep, markTutorial, placeTrainingDummy, tutorialCopy, TUTORIAL_STEPS } = await import('../js/realm-tutorial.js');
  let lesson = { flags: {}, completedMissions: [], wins: 0 };
  const lessonOrder = [];
  for (let i = 0; i < 5; i++) {
    lessonOrder.push(tutorialStep(lesson));
    const next = nextTutorialStep(tutorialStep(lesson));
    if (next === 'dummy') {
      const dummy = {
        visible: false,
        position: { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
        rotation: { x: 1, y: 0, z: 1, set(x, y, z) { this.x = x; this.y = y; this.z = z; } },
        scale: { set() {} }
      };
      const spot = placeTrainingDummy(dummy, { x: 1, z: -2 }, Math.PI, () => 0);
      const dist = Math.hypot(spot.x - 1, spot.z - (-2));
      assert(dummy.visible, 'step 5 reveals the dummy');
      assert(dist <= 4 && dist >= 2, 'dummy is within 4u in front of the player');
      assert(Math.abs(dummy.rotation.x) < 0.01 && Math.abs(dummy.rotation.z) < 0.01, 'dummy stays upright');
    }
    lesson = markTutorial(lesson, next || 'done', !next);
  }
  assert(lessonOrder.join(',') === 'walk,run,jump,fly,dummy', 'lesson advances through all five steps');
  const freshLesson = { flags: {}, completedMissions: [], wins: 0 };
  const atGuide = exploreStart(freshLesson, { x: 0, z: 38, yaw: 0 }, { x: 0, z: -2 });
  assert(atGuide.z === -2 && atGuide.x === 0, 'first lesson reloads at the plaza spawn');
  assert(!tutorialSkipped(freshLesson), 'a new player is still in the lesson');
  const resumed = exploreStart(
    { flags: { tutorialDone: true }, completedMissions: [], wins: 0 },
    { x: 0, z: 38, yaw: 1 },
    { x: 0, z: -2 }
  );
  assert(resumed.z === 38, 'after the lesson a saved position is kept');
  assert(!tutorialSkipped({ flags: {}, completedMissions: ['plaza_briefing'], wins: 1 }), 'the guide talk does not end the lesson');
  const far = exploreStart(
    { flags: { tutorialDone: true }, completedMissions: [], wins: 0 },
    { x: 180, z: 40, yaw: 0 },
    { x: 0, z: -2 },
    { x: 0, z: 38 }
  );
  assert(Math.abs(far.z - 32) < 1, `a far save resumes near the goal (${far.z})`);
  for (const step of TUTORIAL_STEPS) {
    const touchCopy = tutorialCopy(step.id, true);
    assert(!touchCopy.includes('Press W'), `touch lesson for ${step.id} does not say Press W`);
    assert(touchCopy.length > 8, `touch lesson for ${step.id} has body text`);
  }
  assert(tutorialCopy('walk', false).includes('Press W'), 'keyboard lesson still names W');

  const { exploreFogDensity, hitShakePixels, HIT_STOP_SEC, HIT_TEXT_MS } = await import('../js/realm-explore.js');
  const fogSamples = [];
  for (let i = 0; i < 30; i++) fogSamples.push(exploreFogDensity(0.0035, i % 2 === 0));
  assert(fogSamples.every((d) => d === 0.0035), 'clearing fog density holds for 30 frames');
  assert(exploreFogDensity(null, false) === 0.012, 'painted ground fog returns when the hold lifts');
  assert(HIT_STOP_SEC >= 0.05 && HIT_STOP_SEC <= 0.08, 'hit-stop is 50–80 ms');
  assert(HIT_TEXT_MS >= 400, 'damage text stays at least 400 ms');
  assert(hitShakePixels(16) > 0 && hitShakePixels(16) <= 8, 'a short frame may shake by a few pixels');
  assert(hitShakePixels(140) === 0, 'a frame over 100 ms skips the shake');

  const { REALM_LIGHTING } = await import('../js/realm-planet.js');
  const fill = REALM_LIGHTING.hemi + REALM_LIGHTING.ambient;
  const ratio = REALM_LIGHTING.sun / fill;
  assert(ratio > 3.6 && ratio < 4.4, `key-to-fill ratio is about 4:1 (${ratio.toFixed(2)})`);
  assert(REALM_LIGHTING.rim >= 0.3, 'the cool rim light stays');

  {
    const THREE = await import('../js/vendor/three/three.module.min.js');
    const heroMod = await import('../js/realm-vrm-hero.js');
    const { buildRealmCharacter } = await import('../js/realm-character.js');
    const { createCombatant, updateCombatant, resolveRealmCombat, measureFighter } = await import('../js/realm-combat.js');
    const { buildPlayerDef, getBossDef } = await import('../js/realm-roster.js');
    const scene = new THREE.Scene();
    const playerStand = buildRealmCharacter({ visual: { outfit: 0x0f766e } });
    const foeStand = buildRealmCharacter({ visual: { model: 'vrm', vrm: 'mem://missing-opponent.vrm', outfit: 0x7c3aed } });
    playerStand.root.position.set(-4.5, 0, 0);
    foeStand.root.position.set(4.5, 0, 0);
    scene.add(playerStand.root, foeStand.root);
    const arrived = new THREE.Group();
    arrived.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.7, 0.4)));
    assert(heroMod.adoptHeroModel(playerStand.root, arrived), 'the loaded fighter joins its parent');
    assert(arrived.parent === scene && playerStand.root.parent == null, 'only the upgraded fighter is detached');
    assert(foeStand.root.parent === scene && foeStand.root.visible, 'the other fighter stays in the scene');
    const previousFetch = globalThis.fetch;
    globalThis.fetch = async () => ({ ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) });
    const failed = await heroMod.scheduleHeroUpgrade(foeStand, { visual: { model: 'vrm', vrm: 'mem://missing-opponent.vrm' } });
    globalThis.fetch = previousFetch;
    assert(failed == null, 'a failed VRM does not replace the fighter');
    assert(foeStand.root.parent === scene && foeStand.root.visible, 'a failed VRM keeps a visible fallback');
    let fallbackMeshes = 0;
    foeStand.root.traverse((obj) => { if (obj.isMesh && obj.visible) fallbackMeshes += 1; });
    assert(fallbackMeshes > 0, 'the fallback has visible meshes');

    const vrmFiles = {};
    for (const name of ['ren-kai.vrm', 'mira-sol.vrm', 'orin-quill.vrm', 'vesper-lane.vrm']) {
      const buf = await fs.readFile(path.join(root, '../assets/realm', name));
      vrmFiles[name] = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    }
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async (url) => {
      const name = String(url).split('/').pop().replace(/^duel-/, '');
      const bytes = vrmFiles[name];
      if (!bytes) return { ok: false, status: 404, arrayBuffer: async () => new ArrayBuffer(0) };
      return { ok: true, arrayBuffer: async () => bytes.slice(0) };
    };
    globalThis.self = globalThis;
    const waitKind = async (combatant) => {
      const start = Date.now();
      while (Date.now() - start < 12000) {
        if (combatant.model?.kind === 'vrm' && combatant.model.root?.parent) return;
        await new Promise((resolve) => setTimeout(resolve, 40));
      }
      throw new Error(`${combatant.def?.name || combatant.id} never became a visible VRM`);
    };
    const bossFile = { city_echo: 'mira-sol.vrm', forest_echo: 'orin-quill.vrm', peak_echo: 'vesper-lane.vrm' };
    for (const bossId of ['city_echo', 'forest_echo', 'peak_echo']) {
      const arena = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1280 / 800, 0.1, 120);
      camera.position.set(0, 4.8, 13.5);
      camera.lookAt(0, 1.3, 0);
      camera.updateProjectionMatrix();
      const playerDef = buildPlayerDef({ presetId: 'ren_kai' });
      playerDef.visual = { ...playerDef.visual, vrm: 'mem://duel-ren-kai.vrm' };
      const foeDef = getBossDef(bossId);
      foeDef.visual = { ...foeDef.visual, vrm: `mem://duel-${bossFile[bossId]}` };
      const p1 = createCombatant({ scene: arena, def: playerDef, side: 'p1' });
      const p2 = createCombatant({ scene: arena, def: foeDef, side: 'p2' });
      await waitKind(p1);
      await waitKind(p2);
      const you = measureFighter(p1.model.root, camera);
      const foe = measureFighter(p2.model.root, camera);
      assert(you.inScene && you.visible && you.inFrustum && you.screenW > 1 && you.screenH > 1, `${bossId} player is on screen`);
      assert(foe.inScene && foe.visible && foe.meshes > 0 && foe.inFrustum && foe.screenW > 1 && foe.screenH > 1, `${bossId} opponent is on screen (${JSON.stringify(foe)})`);
      const faceGap = Math.abs(Math.atan2(Math.sin(p1.model.root.rotation.y - p2.model.root.rotation.y), Math.cos(p1.model.root.rotation.y - p2.model.root.rotation.y)));
      assert(Math.abs(faceGap - Math.PI) < 0.25, `${bossId} fighters face each other`);
      const mixer = p2.model.root.userData.mixer;
      const beforeTime = mixer?.time || 0;
      p2.model.setAnim?.('walk');
      p2.model.animate?.(0.2, { moving: true, moveSpeed: 0.8, sprint: false, airborne: false, guarding: false });
      assert((mixer?.time || 0) > beforeTime, `${bossId} opponent animates`);
      p1.x = -0.8;
      p2.x = 0.8;
      p1.facing = 1;
      p2.facing = -1;
      const hp = p2.hp;
      p1.assistTarget = p2;
      p2.assistTarget = p1;
      p1.input.punch = true;
      for (let i = 0; i < 40; i++) {
        updateCombatant(p1, 1 / 60, { radius: 9 });
        updateCombatant(p2, 1 / 60, { radius: 9 });
        resolveRealmCombat(p1, p2, null, 1 / 60);
      }
      assert(p2.hp < hp, `${bossId} punch lands (${p2.hp} of ${hp})`);
      p1.model.dispose?.();
      p2.model.dispose?.();
    }
    globalThis.fetch = savedFetch;
  }

  const host = globalThis.window || globalThis;
  if (typeof host.addEventListener !== 'function') host.addEventListener = () => {};
  if (typeof host.removeEventListener !== 'function') host.removeEventListener = () => {};
  if (!globalThis.window) globalThis.window = host;
  if (!globalThis.document || typeof globalThis.document.addEventListener !== 'function') {
    globalThis.document = {
      hidden: false,
      addEventListener() {},
      removeEventListener() {},
      querySelector() { return null; },
      getElementById() { return null; }
    };
  }
  const THREE = await import('../js/vendor/three/three.module.min.js');
  const flightWorld = {
    sampleHeight() { return 0; },
    groundY() { return 0; },
    clampToWorld(x, z) { return { x, z }; },
    playRadius: 100000,
    markers: {},
    relics: []
  };
  for (const fps of [2, 5]) {
    const root = new THREE.Group();
    root.position.set(0, 8, 0);
    const pilot = createExplorer({
      camera: new THREE.PerspectiveCamera(),
      playerRoot: root,
      world: flightWorld
    });
    pilot.pressKey('Space', true);
    pilot.pressKey('KeyW', true);
    pilot.setFlying(true);
    root.position.y = 8;
    const frameDt = 1 / fps;
    const frames = Math.round(3 / frameDt);
    for (let i = 0; i < frames; i++) substepSimulation((step) => pilot.update(step), frameDt);
    const flown = Math.hypot(root.position.x, root.position.z);
    const climbed = Math.abs(root.position.y - 8);
    assert(flown <= 42, `3s of W flight at ${fps} fps stays within 42u horizontal (moved ${flown.toFixed(1)})`);
    assert(climbed <= 10, `take-off climb at ${fps} fps stays modest (${climbed.toFixed(1)})`);
    pilot.dispose();
  }

  const vrmPath = path.join(root, '../assets/realm/ren-kai.vrm');
  const vrmBuf = await fs.readFile(vrmPath);
  assert(vrmBuf.readUInt32LE(0) === 0x46546c67, 'ren kai file is a glb');
  const jsonLen = vrmBuf.readUInt32LE(12);
  const vrmJson = JSON.parse(vrmBuf.slice(20, 20 + jsonLen).toString('utf8'));
  const vrmExt = vrmJson.extensions?.VRMC_vrm;
  assert(vrmExt?.specVersion === '1.0', 'ren kai is vrm 1.0');
  assert(vrmExt.meta?.name === 'Ren Kai', 'vrm meta names ren kai');
  assert(vrmExt.meta?.licenseUrl === 'https://vrm.dev/licenses/1.0/', 'vrm license url is one three-vrm accepts');
  for (const bone of ['hips', 'spine', 'head', 'leftUpperArm', 'leftLowerArm', 'leftHand', 'rightUpperArm', 'rightHand', 'leftUpperLeg', 'leftFoot']) {
    assert(vrmExt.humanoid?.humanBones?.[bone]?.node != null, `vrm humanoid has ${bone}`);
  }
  assert(vrmExt.expressions?.preset?.blink && vrmExt.expressions?.preset?.aa, 'blink and shout expressions');
  assert(vrmExt.expressions?.custom?.determined, 'determined expression');
  assert(vrmJson.extensionsUsed?.includes('VRMC_materials_mtoon'), 'mtoon extension declared');
  const packed = vrmBuf.slice(20, 20 + jsonLen).toString('utf8');
  assert(!/goku|kame|saiyan|悟空/i.test(packed), 'vrm json has no borrowed names');
  const stats = JSON.parse(await fs.readFile(path.join(root, '../assets/realm/ren-kai.stats.json'), 'utf8'));
  assert(stats.triangles >= 15000 && stats.triangles <= 25000, 'ren kai stays in the 15-25k triangle band');
  assert(stats.bytes === vrmBuf.length && stats.bytes < 3 * 1024 * 1024, 'ren kai file is under 3mb');
  const credits = await fs.readFile(path.join(root, '../assets/realm/CREDITS.md'), 'utf8');
  assert(/original/i.test(credits) && /MIT/.test(credits), 'credits record original art and the MIT runtime');
  assert(/build-realm-heroes\.py/.test(credits), 'credits point at the blender generator');
  const clipNames = (vrmJson.animations || []).map((clip) => String(clip.name || '').toLowerCase());
  for (const clipName of ['idle', 'walk', 'run', 'punch', 'kick', 'special', 'dawn']) {
    assert(clipNames.some((name) => name.startsWith(clipName)), `ren kai clip ${clipName}`);
  }

  const heroMod = await import('../js/realm-vrm-hero.js');
  globalThis.self = globalThis;
  const vrmBytes = vrmBuf.buffer.slice(vrmBuf.byteOffset, vrmBuf.byteOffset + vrmBuf.byteLength);
  const previousFetch = globalThis.fetch;
  globalThis.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => vrmBytes.slice(0)
  });
  const posed = await heroMod.loadVrmHero({ visual: { model: 'vrm', vrm: 'mem://ren-kai.vrm' } });
  globalThis.fetch = previousFetch;
  let upperArm = null;
  posed.root.traverse((obj) => {
    if (obj.name === 'left_upper_arm') upperArm = obj;
  });
  assert(upperArm, 'loaded hero has an upper-arm bone');
  const rest = new THREE.Quaternion();
  upperArm.quaternion.copy(rest);
  const mixer = posed.root.userData.mixer;
  const mixerBefore = mixer.time;
  posed.animate(0.2, {});
  assert(mixer.time > mixerBefore, 'world mixer is ticked');
  const idleArm = upperArm.quaternion.clone();
  const idleDrop = idleArm.angleTo(rest);
  assert(idleDrop > 0.6, `world idle drops the upper arm from rest (${idleDrop.toFixed(3)} rad)`);
  posed.root.updateMatrixWorld(true);
  const shoulder = new THREE.Vector3();
  const handPos = new THREE.Vector3();
  upperArm.getWorldPosition(shoulder);
  posed.vrm.humanoid.getRawBoneNode('leftHand').getWorldPosition(handPos);
  assert(handPos.y < shoulder.y - 0.15, `idle hand hangs below the shoulder (${handPos.y.toFixed(2)} vs ${shoulder.y.toFixed(2)})`);
  let shin = null;
  let headMesh = null;
  posed.vrm.scene.traverse((obj) => {
    if (obj.name === 'Cylinder005') shin = obj;
    if (obj.name === 'head_mesh') headMesh = obj;
  });
  assert(shin && headMesh, 'ren kai has a shin and a head');
  function skinnedYs(mesh) {
    mesh.skeleton.update();
    const position = mesh.geometry.attributes.position;
    const skinIndex = mesh.geometry.attributes.skinIndex;
    const skinWeight = mesh.geometry.attributes.skinWeight;
    const vertex = new THREE.Vector3();
    const skinned = new THREE.Vector3();
    const temp = new THREE.Vector3();
    const matrix = new THREE.Matrix4();
    let minY = Infinity;
    let maxY = -Infinity;
    for (let i = 0; i < position.count; i += 4) {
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
      if (skinned.y > maxY) maxY = skinned.y;
    }
    return { minY, maxY };
  }
  posed.root.updateMatrixWorld(true);
  const shinSpan = skinnedYs(shin);
  const headSpan = skinnedYs(headMesh);
  assert(shinSpan.maxY < headSpan.minY - 0.15, `shin stays below the head (${shinSpan.maxY.toFixed(2)} vs ${headSpan.minY.toFixed(2)})`);
  posed.vrm.scene.traverse((obj) => {
    if (!obj.isSkinnedMesh || /hair|eye|lash|head/i.test(obj.name || '')) return;
    const span = skinnedYs(obj);
    const tall = span.maxY - span.minY > 0.35;
    assert(!(tall && span.maxY > headSpan.minY - 0.05), `no mesh behind the head (${obj.name} ${span.maxY.toFixed(2)} vs ${headSpan.minY.toFixed(2)})`);
  });
  let boot = null;
  posed.vrm.scene.traverse((obj) => { if (obj.name === 'Cube') boot = obj; });
  const bootSpan = skinnedYs(boot);
  assert(boot && bootSpan.minY < 0.06 && bootSpan.minY > -0.04, `feet meet the shadow (${bootSpan.minY.toFixed(3)})`);
  const foot = posed.vrm.humanoid.getRawBoneNode('leftFoot');
  const footAt = () => {
    posed.root.updateMatrixWorld(true);
    return foot.getWorldPosition(new THREE.Vector3());
  };
  const idleFoot = footAt();
  posed.animate(0.4, { moving: true, moveSpeed: 0.2, horizSpeed: 0 });
  const stillFoot = footAt();
  assert(Math.abs(stillFoot.z - idleFoot.z) < 0.05, `idle legs stay still at zero speed (${(stillFoot.z - idleFoot.z).toFixed(3)})`);
  function bonePos(name) {
    posed.root.updateMatrixWorld(true);
    return posed.vrm.humanoid.getRawBoneNode(name).getWorldPosition(new THREE.Vector3());
  }
  const idleLeftHand = bonePos('leftHand');
  const idleRightHand = bonePos('rightHand');
  const idleRightFoot = bonePos('rightFoot');
  const idleLeftFoot = bonePos('leftFoot');
  posed.animate(0.001, { moving: true, moveSpeed: 0.6, horizSpeed: 4 });
  const stepA = footAt();
  posed.animate(0.42, { moving: true, moveSpeed: 0.6, horizSpeed: 4 });
  const stepB = footAt();
  const stride = Math.hypot(stepA.x - stepB.x, stepA.z - stepB.z);
  assert(stride > 0.35, `walk swings the foot at gameplay scale (${stride.toFixed(2)} m)`);
  const walkDrop = upperArm.quaternion.angleTo(idleArm);
  assert(walkDrop > 0.25, `world walk swings the upper arm (${walkDrop.toFixed(3)} rad)`);
  const walkLeft = bonePos('leftHand');
  const walkRight = bonePos('rightHand');
  const armLeft = walkLeft.z - idleLeftHand.z;
  const armRight = walkRight.z - idleRightHand.z;
  assert(armLeft * armRight < 0, `arms swing out of phase (${armLeft.toFixed(2)} vs ${armRight.toFixed(2)})`);
  posed.setAnim('punch');
  posed.animate(0.16, { horizSpeed: 0, moving: false });
  const punchDrop = upperArm.quaternion.angleTo(rest);
  assert(punchDrop > 0.45, `world punch leaves the rest pose (${punchDrop.toFixed(3)} rad)`);
  const punchHand = bonePos('rightHand');
  assert(punchHand.z > idleRightHand.z + 0.18, `punch extends the fist (${punchHand.z.toFixed(2)} vs ${idleRightHand.z.toFixed(2)})`);
  posed.setAnim('kick');
  posed.animate(0.24, { horizSpeed: 0, moving: false });
  const kickFoot = bonePos('rightFoot');
  const plantFoot = bonePos('leftFoot');
  assert(kickFoot.z > idleRightFoot.z + 0.25, `kick snaps the foot forward (${kickFoot.z.toFixed(2)})`);
  assert(Math.abs(plantFoot.z - idleLeftFoot.z) < 0.22, `the support foot stays planted (${plantFoot.z.toFixed(2)})`);
  posed.setAnim('idle');
  posed.setPower(true);
  posed.animate(0.4, {});
  const shell = posed.root.getObjectByName('ren-aura-shell');
  assert(shell && shell.material.opacity > 0.1 && shell.material.opacity < 0.4, `dawn aura is a thin rim (${shell?.material?.opacity})`);
  assert(shell.scale.y < 1.8, 'dawn aura does not swell into an egg');
  posed.setPower(false);
  posed.animate(0.05, {});
  assert(shell.material.opacity === 0, 'dawn aura is gone on the fade frame');
  posed.dispose?.();
  const piaBuf = await fs.readFile(path.join(root, '../assets/realm/pia-brook.vrm'));
  const piaBytes = piaBuf.buffer.slice(piaBuf.byteOffset, piaBuf.byteOffset + piaBuf.byteLength);
  globalThis.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => piaBytes.slice(0)
  });
  const pia = await heroMod.loadVrmHero({ visual: { model: 'vrm', vrm: 'mem://pia-brook.vrm' } });
  let piaHead = null;
  pia.vrm.scene.traverse((obj) => { if (obj.name === 'head_mesh') piaHead = obj; });
  assert(piaHead, 'pia has a head mesh');
  pia.root.updateMatrixWorld(true);
  const piaHeadSpan = skinnedYs(piaHead);
  pia.vrm.scene.traverse((obj) => {
    if (!obj.isSkinnedMesh || /hair|eye|lash|head/i.test(obj.name || '')) return;
    const span = skinnedYs(obj);
    const tall = span.maxY - span.minY > 0.35;
    assert(!(tall && span.maxY > piaHeadSpan.minY - 0.05), `pia has no mesh behind the head (${obj.name} ${span.maxY.toFixed(2)} vs ${piaHeadSpan.minY.toFixed(2)})`);
  });
  pia.dispose?.();
  globalThis.fetch = async () => ({
    ok: true,
    arrayBuffer: async () => vrmBytes.slice(0)
  });
  const fallbackHost = new THREE.Group();
  const standIn = character.buildRealmCharacter({
    visual: { model: 'vrm', vrm: 'mem://ren-kai.vrm', height: 1.62 }
  });
  fallbackHost.add(standIn.root);
  const upgraded = await heroMod.scheduleHeroUpgrade(standIn, {
    visual: { model: 'vrm', vrm: 'mem://ren-kai.vrm' }
  });
  globalThis.fetch = previousFetch;
  let visibleFallback = 0;
  fallbackHost.traverse((obj) => {
    const marked = obj.userData?.fallbackMesh || obj.name === 'hero-fallback' || obj.name === 'hero-placeholder';
    if (marked && obj.visible) visibleFallback += 1;
  });
  assert(upgraded?.kind === 'vrm', 'the world path swaps in the vrm');
  assert(visibleFallback === 0, `no fallback mesh stays visible (${visibleFallback})`);
  assert(!standIn.root.parent, 'the fallback root leaves the scene graph');
  standIn.root.traverse((obj) => {
    if (obj.isMesh) {
      assert(obj.visible === false && obj.castShadow === false, 'fallback meshes are hidden and do not cast shadows');
    }
  });
  const planet = await fs.readFile(path.join(root, '../js/realm-planet.js'), 'utf8');
  assert(planet.includes('MeshToonMaterial'), 'training dummy uses a toon material');
  assert(planet.includes('hpFill.geometry.translate'), 'dummy health bar is left-anchored');
  const adventure = await fs.readFile(path.join(root, '../js/realm-adventure.js'), 'utf8');
  assert(adventure.includes('playerModel.root.visible = !expectVrm'), 'blocky hero stays hidden until the vrm loads');
  assert(heroMod.isVrmHero(roster.getAvatarPreset('ren_kai')), 'ren kai is detected as a vrm hero');
  assert(heroMod.isVrmHero(roster.getAvatarPreset('kael_voss')), 'the rival loads as a vrm');
  assert(heroMod.isVrmHero(roster.getAvatarPreset('mira_sol')), 'the heroine loads as a vrm');
  assert(!heroMod.isVrmHero(roster.getAvatarPreset('scout')), 'base presets stay on the mesh builder');
  assert(heroMod.prefersProceduralHero({ location: { search: '?hero=mesh' }, navigator: {} }) === true, 'hero=mesh skips the vrm');
  assert(heroMod.prefersProceduralHero({ location: { search: '' }, navigator: { deviceMemory: 2 } }) === true, 'low memory skips the vrm');
  assert(heroMod.prefersProceduralHero({ location: { search: '' }, navigator: { connection: { saveData: true } } }) === true, 'save-data skips the vrm');
  assert(heroMod.prefersProceduralHero({ location: { search: '?hero=vrm' }, navigator: { deviceMemory: 1 } }) === false, 'hero=vrm forces the model');
  assert(heroMod.prefersProceduralHero({ location: { search: '' }, navigator: { deviceMemory: 8 } }) === false, 'a normal device loads the vrm');

  const splatMod = await import('../js/realm-splat-zone.js');
  assert(splatMod.prefersSplatZone({ location: { search: '?splat=off' }, navigator: {}, document: { createElement: () => ({ getContext: () => ({}) }) } }) === false, 'splat=off stays in the mesh world');
  assert(splatMod.prefersSplatZone({ location: { search: '?splat=on' }, navigator: { deviceMemory: 1, connection: { saveData: true } } }) === true, 'splat=on forces the clearing');
  assert(splatMod.prefersSplatZone({ location: { search: '' }, navigator: { deviceMemory: 2 }, document: { createElement: () => ({ getContext: () => ({}) }) } }) === false, 'low memory skips the splat');
  const ground = JSON.parse(await fs.readFile(path.join(root, '../assets/realm/forest-relics-ground.json'), 'utf8'));
  assert(ground.nx * ground.nz === ground.heights.length, 'clearing heightfield is a full grid');
  assert(ground.relics.length === 3, 'the clearing hides three relics');
  assert((ground.obstacles || []).length < 64, 'clearing collision is a few cylinders, not the splat list');
  const thinned = splatMod.thinPackedSplats({
    numSplats: 8,
    packedArray: Uint32Array.from([0, 1, 2, 3, 10, 11, 12, 13, 20, 21, 22, 23, 30, 31, 32, 33, 40, 41, 42, 43, 50, 51, 52, 53, 60, 61, 62, 63, 70, 71, 72, 73]),
    needsUpdate: false
  }, 4);
  assert(thinned === 4, 'a weak device keeps a 120k-style stride subset');
  assert(splatMod.weakSplatDevice({ location: { search: '?splat=low' }, navigator: {} }) === true, 'splat=low forces the small cloud');
  assert(splatMod.splatBudget({ location: { search: '?splat=low' }, navigator: {} }) === 120000, 'a weak device uses the 120k cloud');
  const software = {
    getContext: () => ({
      getExtension: () => ({ UNMASKED_RENDERER_WEBGL: 1 }),
      getParameter: () => 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))'
    })
  };
  assert(splatMod.splatBudget({ location: { search: '' }, navigator: { deviceMemory: 8 } }, software) === 52000, 'software rendering keeps a tree-weighted cloud');
  const mixed = {
    numSplats: 6,
    packedArray: Uint32Array.from([1, 0, 0, 5, 2, 0, 0, 9, 3, 0, 0, 250, 4, 0, 0, 8, 5, 0, 0, 7, 6, 0, 0, 6]),
    needsUpdate: false
  };
  assert(splatMod.keepForestSplats(mixed, 3, 0.34) === 3, 'the forest mix keeps a fixed count');
  const scores = [];
  for (let i = 0; i < 3; i++) scores.push(mixed.packedArray[i * 4 + 3]);
  assert(scores.includes(250), `the forest mix keeps the biggest splat (${scores.join(',')})`);
  const fresh = {
    numSplats: 4,
    packedArray: Uint32Array.from([1, 0, 0, 10, 2, 0, 0, 240, 3, 0, 0, 40, 4, 0, 0, 180]),
    needsUpdate: false
  };
  assert(splatMod.keepLargestSplats(fresh, 2) === 2, 'the software cloud keeps a fixed count');
  assert(fresh.packedArray[3] === 240 && fresh.packedArray[7] === 180, `largest splats stay (${fresh.packedArray[3]}, ${fresh.packedArray[7]})`);
  assert(splatMod.weakSplatDevice({ location: { search: '' }, navigator: { deviceMemory: 8 } }) === false, 'a normal device keeps the full cloud');
  const exploreSrc = await fs.readFile(path.join(root, '../js/realm-explore.js'), 'utf8');
  assert(/e\.code === 'KeyV'[\s\S]{0,180}faceGoalQueued = true/.test(exploreSrc), 'V queues the camera turn on keydown');
  const adventureSrc = await fs.readFile(path.join(root, '../js/realm-adventure.js'), 'utf8');
  assert(adventureSrc.includes("label: open.length ? 'Clearing relic' : 'Exit ring'"), 'the pill names the exit ring only after the relics');
  assert(adventureSrc.includes('const relic = inClearing ? null'), 'E in the clearing does not collect a relic');
  assert(adventureSrc.includes('walk in'), 'a nearby clearing relic does not ask for E');
  assert(adventureSrc.includes('u · ${dir}'), 'the exit pill keeps a distance and a direction');
  assert(/press E/.test(adventureSrc) && adventureSrc.includes('destDist <= 3.8'), 'press E is only added inside the exit ring');
  const exitWalk = Math.hypot(ground.exit.x - ground.spawn.x, ground.exit.z - ground.spawn.z);
  assert(exitWalk > 2.4 && exitWalk < 4.2, `exit ring is a short walk from spawn (${exitWalk.toFixed(2)})`);
  const sog = await fs.readFile(path.join(root, '../assets/realm/forest-relics.sog'));
  assert(sog.readUInt32LE(0) === 0x04034b50, 'clearing file is a sog zip');
  assert(sog.length > 100000 && sog.length < 12 * 1024 * 1024, 'clearing stays small enough to commit');

  console.log('realm-quest smoke OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
