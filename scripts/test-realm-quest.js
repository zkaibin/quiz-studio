// Smoke checks for Realm Quest data + scalable kernel (no WebGL).
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg);
};

async function main() {
  const {playGesture,playNotes,playReply}=await import('../js/realm-pet-play.js');
  const touchSurface=new EventTarget();
  const point=(x,y)=>({pointerId:1,clientX:x,clientY:y});
  const send=(type,x=0,y=0)=>touchSurface.dispatchEvent(Object.assign(new Event(type),point(x,y)));
  const reactions=[];
  const begin=()=>playGesture(point(0,0),action=>reactions.push(action),touchSurface);
  begin(); send('pointerup',3,2);
  begin(); send('pointerup',40,2);
  begin(); send('pointermove',40,2); send('pointerup');
  begin(); send('pointerup',0,-50);
  for(const reason of ['pointercancel','lostpointercapture','blur','pointerdown']) {
    begin(); send(reason); send('pointerup');
  }
  assert(reactions.join()==='tap,stroke,tickle,leap','pet gestures and interruptions');
  assert(playReply('Pip','leap',0)!==playReply('Boba','leap',0),'pet-specific tricks');
  assert(playReply('Pip','hug',0)!==playReply('Pip','hug',1),'vary cuddle replies');
  assert(playNotes([[500,0,.1]],'tickle').length===4,'four-note giggle');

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
  assert(ren?.name === 'Ren Kai' && ren.visual?.model === 'glb', 'ren kai is the glb hero');
  assert(roster.getAvatarPreset('goku')?.id === 'ren_kai', 'old goku id maps to ren kai');
  assert(!/goku|saiyan|super/i.test(`${ren.name} ${ren.blurb}`), 'hero copy is original');
  assert(ren.visual.outfit !== 0xea580c && ren.visual.undershirt !== 0x1d4ed8, 'hero is not an orange gi with a blue undershirt');
  assert(roster.getAvatarPreset('vegeta')?.id === 'kael_voss', 'old vegeta id maps to kael');
  assert(roster.getAvatarPreset('android18')?.name === 'Mira Sol', 'android 18 id maps to mira');
  assert(roster.getAvatarPreset('piccolo')?.name === 'Orin Quill', 'piccolo id maps to orin');
  assert(roster.getAvatarPreset('frieza')?.name === 'Vesper Lane', 'frieza id maps to vesper');
  assert(roster.getAvatarPreset('kael_voss')?.visual?.model === 'glb', 'rival is a glb');
  assert(roster.getAvatarPreset('scout')?.tag === 'Base', 'base presets kept as fallback');
  const def = roster.buildPlayerDef({ presetId: 'ember', name: 'Test' });
  assert(def.visual && def.name === 'Test', 'player def visual');
  assert(def.visual.figure === 'masculine', 'ember is masculine');
  assert(roster.buildPlayerDef({ presetId: 'lotus' }).visual.figure === 'feminine', 'lotus is feminine');
  assert(roster.REALM_BOSSES.length === 5, 'five bosses');
  const bossDef = roster.getBossDef(roster.REALM_BOSSES[0]);
  assert(bossDef.visual && bossDef.name, 'native boss def');
  assert(bossDef.name.includes('Mira Sol'), `street phantom hud names Mira Sol (${bossDef.name})`);
  assert(Number(roster.REALM_BOSSES[0].hpMul) < 1, 'street phantom has less hp than the hero');
  assert(Number(roster.REALM_BOSSES[2].hpMul) > 1, 'final boss hpMul tunable');
  assert(!Object.prototype.hasOwnProperty.call(roster.REALM_BOSSES[0], 'fighterId')
    || !roster.REALM_BOSSES[0].fighterId, 'bosses are not arena fighter ids');


  const combat = await import('../js/realm-combat.js');
  assert(typeof combat.createCombatant === 'function', 'native combat export');
  assert(typeof combat.updateCombatant === 'function', 'combat update export');

  const {advanceChime,chimeStep}=await import('../js/realm-chime.js');
  for(const pet of ['', 'Boba']) {
    let flags={pet,chimeTracking:true};
    advanceChime(flags,1);
    assert(chimeStep(flags)===0,'cannot skip the ribbon');
    advanceChime(flags,0);
    flags=progress.saveProgress({flags}).flags;
    assert(chimeStep(flags)===1 && flags.pet===pet,'first checkpoint persists');
    advanceChime(flags,1);
    assert(!advanceChime(flags,2,false) && chimeStep(flags)===2,'loss permits retry');
    assert(advanceChime(flags,2,true)===40 && !flags.chimeTracking,'guardian reward');
    flags=progress.saveProgress({flags}).flags;
    flags.chimeTracking=true;
    assert(!advanceChime(flags,2,true) && chimeStep(flags)===3,'no repeat XP after reload');
  }
  const {mixLevel}=await import('../js/realm-audio.js');
  assert(mixLevel({},'effects')===100 && mixLevel({effects:0},'effects')===0,'effects volume');
  for(const fps of [30,60]) {
    const cpu={alive:true,x:6,stamina:100,attackTimer:0,input:{},cooldown:{}};
    const player={alive:true,x:0,y:0};
    combat.updateCombatCpu(cpu,player,'forest_echo',1/fps);
    assert(cpu.tactics.move==='special','forest ranged response');
    assert(combat.updateCombatCpu(cpu,player,'forest_echo',1/fps).includes('Fly or guard'),'blast warning');
    for(let n=0;n<fps && !cpu.input.special;n++) combat.updateCombatCpu(cpu,player,'forest_echo',1/fps);
    assert(cpu.input.special,'warning leads to committed attack');
    assert(!combat.evaded(cpu,player),'standing still does not count as dodging');
    player.y=2;
    assert(combat.evaded(cpu,player),'leaving the line of fire');
    cpu.attackHit=true;
    assert(!combat.evaded(cpu,player),'no dodge after contact');
  }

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
      assert(raw.presets.some((p) => p.id === 'ren_kai' && p.visual?.model === 'glb'), 'json has ren kai glb preset');
      assert(!raw.presets.some((p) => p.id === 'goku'), 'json no longer has a goku preset');
      assert(!/goku|saiyan|kame/i.test(JSON.stringify(raw.presets[0])), 'first preset has no borrowed marks');
      assert(raw.presets.some((p) => p.id === 'scout' && p.tag === 'Base'), 'json keeps base fallback');
    }
    if (file === 'bosses.json') assert(raw.bosses.length === 5, 'bosses json count');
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
  // Replay the campaign with legacy and current relic IDs, reloading after every award.
  const storage = new Map();
  globalThis.localStorage = {
    getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v)
  };
  const {resumeCampaign,finishMission,canDuel,pickRelic,nextMissionId,getMission} = missions;
  for (const route of ['clearing_relic_', 'relic_']) {
    storage.clear();
    let p = progress.loadProgress();
    assert(!canDuel(p, 'city_echo'), 'guide required before first duel');
    assert(finishMission(p,getMission('battle_peak')) === p, 'cannot skip ahead');
    let expected = 0;
    for (const m of missions.MISSIONS) {
      assert(p.activeMissionId === m.id, 'correct next objective ' + m.id);
      if (m.bossId) assert(canDuel(p, m.bossId), 'active duel unlocked');
      if (m.kind === 'collect') {
        assert(finishMission(p,m) === p, 'no credit for missing relics');
        const old = resumeCampaign({...p, flags:{clearingDone:true}});
        assert(finishMission(old,m).activeMissionId === 'lake_crossing','old clearing saves recover');
        for (let i=0; i<3; ++i) {
          const id=route+i;
          p = pickRelic(p,id);
          progress.saveProgress(p);
          p = resumeCampaign(progress.loadProgress());
          assert(p.relics===i+1 && pickRelic(p,id)===p, 'unique relics survive reload');
        }
      }
      p = finishMission(p,m);
      expected += m.xp;
      progress.saveProgress(p);
      p = resumeCampaign(progress.loadProgress());
      assert(p.xp===expected && finishMission(p,m)===p, 'single mission award');
    }
    assert(p.activeMissionId===null && getMission(null)===null && nextMissionId(p)===null,'free roam persists');
    assert(resumeCampaign({...p,activeMissionId:'plaza_briefing'}).activeMissionId===null,'repair old final save');
    assert(canDuel(p,'peak_echo') && canDuel(p,'city_echo'),'rematches stay available');
  }
  delete globalThis.localStorage;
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
  const peak = exploreStart({flags:{tutorialDone:true}}, {x:22,z:100,yaw:1});
  assert(peak.z===100, "valid mountain saves survive the free-roam transition");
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
  assert(exploreFogDensity(false) === 0.012 && exploreFogDensity(true) === 0.009, 'ground and flight fog');
  assert(HIT_STOP_SEC >= 0.05 && HIT_STOP_SEC <= 0.08, 'hit-stop is 50–80 ms');
  assert(HIT_TEXT_MS >= 400, 'damage text stays at least 400 ms');
  assert(hitShakePixels(16) > 0 && hitShakePixels(16) <= 8, 'a short frame may shake by a few pixels');
  assert(hitShakePixels(140) === 0, 'a frame over 100 ms skips the shake');

  {
    const { resolutionBudget, terrainWindow } = await import('../js/realm-graphics.js');
    const { createCollisionWorld } = await import('../js/realm-collision.js');
    const { PlaneGeometry } = await import('../js/vendor/three/three.module.min.js');
    const adaptive = resolutionBudget(3, false);
    const initial = adaptive.ratio;
    const sample = (count, ms) => { for (let i=0; i<count; i++) adaptive.sample(ms); };
    sample(19, 50);
    assert(adaptive.ratio === initial, 'wait for a full frame window');
    sample(1, 50);
    const reduced = adaptive.ratio;
    assert(reduced < initial, 'reduce pixel ratio on sustained slow frames');
    sample(79, 16);
    assert(adaptive.ratio === reduced, 'do not oscillate at the slow threshold');
    sample(1, 16);
    assert(adaptive.ratio > reduced, 'recover detail after four fast windows');
    sample(500, 16);
    assert(adaptive.ratio === 1.75, 'cap rendering on high-density displays');
    sample(500, 80);
    assert(adaptive.ratio === 0.8, 'bound resolution loss');

    const terrain = new PlaneGeometry(800, 800, 192, 192);
    const focus = terrainWindow(terrain, 800, 192);
    focus(0,0,0.012);
    const near = terrain.drawRange.count;
    const original = terrain.index.array.slice(0, near);
    const version = terrain.index.version;
    focus(1,0,0.012);
    assert(near < terrain.index.count / 3 && terrain.index.version === version, 'reuse the local terrain window');
    focus(130,0,0.009);
    assert(terrain.drawRange.count > near, 'draw a wider terrain window in flight');
    focus(0,0,0.012);
    assert(original.every((v,i) => terrain.index.array[i] === v), 'terrain survives a round trip');

    const obstacles = createCollisionWorld();
    obstacles.addBox(0, 7, 2, 1, 5);
    obstacles.addCylinder(0, 2.5, 0.1, 3);
    const hit = obstacles.segmentHit(0,1,0,0,1,20);
    assert(Math.abs(hit.t*20 - 2.24) < 1e-6, 'camera stops at a thin post before the wall');
    assert(!obstacles.segmentHit(0,6,0,0,6,20), 'camera clears low obstacles in flight');
    assert(!obstacles.segmentHit(2,1,0,2,1,20), 'camera does not snag on a parallel wall');
  }

  const { REALM_LIGHTING } = await import('../js/realm-planet.js');
  const fill = REALM_LIGHTING.hemi + REALM_LIGHTING.ambient;
  const ratio = REALM_LIGHTING.sun / fill;
  assert(ratio > 3.6 && ratio < 4.4, `key-to-fill ratio is about 4:1 (${ratio.toFixed(2)})`);
  assert(REALM_LIGHTING.rim >= 0.3, 'the cool rim light stays');

  {
    const THREE = await import('../js/vendor/three/three.module.min.js');
    const { createCombatant, updateCombatant, resolveRealmCombat, measureFighter } = await import('../js/realm-combat.js');
    const { buildPlayerDef, getBossDef } = await import('../js/realm-roster.js');
    const savedFetch = globalThis.fetch;
    globalThis.fetch = async file => new Response(await fs.readFile(path.join(root, '..', file)));
    for (const bossId of ['city_echo', 'forest_echo', 'peak_echo']) {
      const arena = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1280 / 800, 0.1, 120);
      camera.position.set(0, 4.8, 13.5);
      camera.lookAt(0, 1.3, 0);
      camera.updateProjectionMatrix();
      const playerDef = buildPlayerDef({ presetId: 'ren_kai' });
      const foeDef = getBossDef(bossId);
      const p1 = await createCombatant({ scene: arena, def: playerDef, side: 'p1' });
      const p2 = await createCombatant({ scene: arena, def: foeDef, side: 'p2' });
      const you = measureFighter(p1.model.root, camera);
      const foe = measureFighter(p2.model.root, camera);
      assert(you.inScene && you.visible && you.inFrustum && you.screenW > 1 && you.screenH > 1, `${bossId} player is on screen`);
      assert(foe.inScene && foe.visible && foe.meshes > 0 && foe.inFrustum && foe.screenW > 1 && foe.screenH > 1, `${bossId} opponent is on screen (${JSON.stringify(foe)})`);
      const faceGap = Math.abs(Math.atan2(Math.sin(p1.model.root.rotation.y - p2.model.root.rotation.y), Math.cos(p1.model.root.rotation.y - p2.model.root.rotation.y)));
      assert(Math.abs(faceGap - Math.PI) < 0.25, `${bossId} fighters face each other`);
      const mixer = p2.model.mixer;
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
  {
    let floor = 0, jumps = 0, lands = 0;
    const avatar = new THREE.Group();
    const player = createExplorer({
      camera: new THREE.PerspectiveCamera(), playerRoot: avatar,
      world: {...flightWorld, groundY: () => floor},
      hooks: {onJump: () => jumps++, onLand: () => lands++}
    });
    const step = (seconds = 1/60) => substepSimulation(player.update, seconds);
    const tap = () => { player.pressKey('KeyC',true); player.pressKey('KeyC',false); };
    player.pressKey('KeyW',true);
    step(0.1);
    step(0.1);
    step(0.05);
    assert(player.velocity.length() >= 3.8, 'walk reaches 3.8 within 250ms');
    player.pressKey('ShiftLeft',true);
    step(0.15);
    const before = avatar.position.clone();
    step(0.7);
    const travel = before.distanceTo(avatar.position);
    assert(travel <= 1.200001 && travel > 1.19, '700ms hitch is bounded at sprint speed');
    player.releaseHeldInputs();
    for (let i=0;i<20;i++) step();
    player.pressKey('Space',true);
    assert(step().jumpPressed && avatar.position.y > 0 && avatar.userData.airborne, 'Space takes off on press');
    player.pressKey('Space',false);
    let peak = 0;
    for (let i=0;i<60;i++) { step(); peak = Math.max(peak,avatar.position.y); }
    assert(peak > 1.4 && jumps === 1 && lands === 1, 'jump clears ground and lands once');
    floor = -2;
    step(0.08);
    tap();
    assert(step().jumpPressed && jumps === 2, '80ms grace after leaving a ledge');
    step(0.2);
    tap();
    assert(!step().jumpPressed, 'no extra jump at the apex');
    for (let i=0;i<60;i++) step();
    floor = -4;
    step(0.15);
    tap();
    assert(!step().jumpPressed, 'ledge grace expires');
    for (let i=0;i<24;i++) step();
    assert(jumps === 2 && lands === 3, 'early airborne input expires before landing');
    floor = -6;
    step(0.28);
    tap();
    step(0.12);
    assert(jumps === 3 && lands === 4 && avatar.userData.airborne, 'buffered jump fires after landing');
    player.dispose();
    console.log('Movement checks', {travel, peak, jumps, lands});
  }
  {
    const {court, encloseCourt} = await import('../js/realm-dojo.js');
    const {createCollisionWorld} = await import('../js/realm-collision.js');
    const collision = createCollisionWorld();
    encloseCourt(collision,0);
    assert(worldPack.buildings.some(([x,z,w,d]) =>
      x===court.x && z===court.z && w===court.width && d===court.depth), 'dojo replaces an authored shell');
    for (let x=4;x<=14;x+=0.2) {
      assert(!collision.overlaps(x,12,0,.48),'practice route stays open');
    }
    assert(collision.overlaps(8,8,0,.48) && collision.overlaps(20,12,0,.48),'solid wings and back wall');
    assert(collision.overlaps(14,12,4,.48),'solid roof');
    assert(collision.overlaps(16.4,12,0,.48),'dummy has a base');
    assert(!collision.segmentHit(13,1.5,12,4,2,12),'camera can look through the door');
    assert(collision.segmentHit(13,1.5,12,13,2,20),'camera stops at screens');
    const hero = new THREE.Group();
    hero.position.set(4,0,12);
    const explorer = createExplorer({
      camera:new THREE.PerspectiveCamera(),playerRoot:hero,world:{...flightWorld,dojo:court,collision}
    });
    explorer.setYaw(-Math.PI/2);
    explorer.pressKey('KeyW',true);
    for(let i=0;i<210;i++) explorer.update(1/60);
    assert(hero.position.x>15 && hero.position.x<16,'walk to practice target');
    explorer.setFlying(true);
    assert(!explorer.isFlying(),'takeoff blocked inside');
    explorer.pressKey('KeyW',false);
    explorer.pressKey('KeyS',true);
    for(let i=0;i<180;i++) explorer.update(1/60);
    assert(hero.position.x<7 && !court.contains(hero.position.x,hero.position.z),'walk back into plaza');
    explorer.setFlying(true);
    assert(explorer.isFlying(),'takeoff restored outside');
    explorer.dispose();
  }
  // The stick can stay pressed while the body is stationary against a wall.
  {
    const root = new THREE.Group();
    let speed;
    const walker = createExplorer({
      camera: new THREE.PerspectiveCamera(), playerRoot: root,
      character: { animate: (_, state) => { speed = state.horizSpeed; } },
      world: {...flightWorld, collision: {
        resolve: () => ({x:0,z:0,stuck:false}), overlaps: () => false
      }}
    });
    walker.pressKey('KeyW',true);
    substepSimulation(walker.update, 0.1);
    assert(!root.userData.moving && speed === 0, 'blocked character stops striding');
    walker.dispose();
  }
  for (const fps of [2, 5]) {
    const root = new THREE.Group();
    root.position.set(0, flightWorld.groundY(0,0), 0);
    const pilot = createExplorer({
      camera: new THREE.PerspectiveCamera(),
      playerRoot: root,
      world: flightWorld
    });
    const listeners = {};
    pilot.bindStick({querySelector:()=>null, getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),
      addEventListener:(key,fn)=>{listeners[key]=fn;}});
    const pointer={pointerId:1,clientX:50,clientY:8,preventDefault(){},stopPropagation(){}};
    listeners.pointerdown(pointer);
    assert(pilot.update(1/60).sprinting, "full stick must advance the run lesson");
    listeners.pointerup(pointer);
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

  const planet = await fs.readFile(path.join(root, '../js/realm-planet.js'), 'utf8');
  assert(planet.includes('MeshToonMaterial'), 'training dummy uses a toon material');
  assert(planet.includes('hpFill.geometry.translate'), 'dummy health bar is left-anchored');
  const exploreSrc = await fs.readFile(path.join(root, '../js/realm-explore.js'), 'utf8');
  assert(/e\.code === 'KeyV'[\s\S]{0,180}faceGoalQueued = true/.test(exploreSrc), 'V queues the camera turn on keydown');
  const adventureSrc = await fs.readFile(path.join(root, '../js/realm-adventure.js'), 'utf8');
  assert(adventureSrc.includes('explorer.nearestRelic(world.relics, Infinity)'), 'waypoint uses available world relics');
  assert(worldPack.relics.length >= 3 && worldPack.relics.every(r => Math.hypot(r.x,r.z) < world.PLAY_RADIUS), 'world relics are in reach');

  console.log('realm-quest smoke OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
