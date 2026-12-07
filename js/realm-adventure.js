// Realm Quest — open-world adventure with avatar creation + mission boss fights.
// Presentation layer on top of js/realm runtime (entities, chunks, net, content).
import * as THREE from './vendor/three/three.module.min.js';
import { buildRealmCharacter } from './realm-character.js';
import { createRealmWorld, dominantBiome } from './realm-world.js';
import { createExplorer } from './realm-explore.js';
import { runRealmBattle } from './realm-battle.js';
import { MISSIONS, getMission, nextMissionId, hydrateMissions } from './realm-missions.js';
import {
  loadProgress, saveProgress, awardXp, completeMission, levelFromXp, resetProgress,
  saveLastPosition
} from './realm-progress.js';
import {
  AVATAR_PRESETS, getAvatarPreset, buildPlayerDef, REALM_BOSSES, hydrateRoster
} from './realm-roster.js';
import { createRealmRuntime, RealmEvents } from './realm/runtime.js';
import { tryCreateGoogleTilesLayer, resolveGoogleMapsKey } from './realm-google-tiles.js';
import { createMinimap, resolveMissionDestination } from './realm-minimap.js';
import { lockBrowserZoom } from './realm-browser-zoom.js';

const $ = (id) => document.getElementById(id);

const els = {
  scene: $('realm-scene'),
  battleScene: $('battle-scene'),
  welcome: $('welcome'),
  avatar: $('avatar-overlay'),
  missionPanel: $('mission-overlay'),
  result: $('result-overlay'),
  hud: $('explore-hud'),
  battleHud: $('battle-hud'),
  prompt: $('interact-prompt'),
  biomeTag: $('biome-tag'),
  missionTitle: $('hud-mission-title'),
  missionSummary: $('hud-mission-summary'),
  levelVal: $('hud-level'),
  xpBar: $('hud-xp'),
  xpText: $('hud-xp-text'),
  toast: $('toast'),
  touchStick: $('virtual-stick'),
  touchInteract: $('touch-interact'),
  touchControls: $('touch-controls'),
  minimapWrap: $('realm-minimap-wrap'),
  minimapCanvas: $('realm-minimap'),
  minimapDestLabel: $('minimap-dest-label'),
  zoomControls: $('zoom-controls'),
  waypointHud: $('waypoint-hud'),
  waypointArrow: $('waypoint-arrow'),
  waypointName: $('waypoint-name'),
  waypointDist: $('waypoint-dist')
};

let progress = loadProgress();
let mode = 'boot'; // boot | avatar | explore | battle | result
let world = null;
let explorer = null;
let playerRoot = null;
let playerModel = null;
let renderer = null;
let camera = null;
let scene = null;
let raf = 0;
let last = 0;
let draftAvatar = null;
let runtime = null;
let remoteRoots = new Map(); // net entity id -> THREE.Group
let positionSaveAcc = 0;
let googleTiles = null;
let minimap = null;
let unlockBrowserZoom = null;

function toast(msg) {
  if (!els.toast) return;
  els.toast.textContent = msg;
  els.toast.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => els.toast.classList.remove('show'), 2600);
  runtime?.bus.emit(RealmEvents.TOAST, { message: msg });
}

function currentAvatar() {
  if (progress.customAvatar) return progress.customAvatar;
  const preset = getAvatarPreset(progress.avatarId);
  return {
    presetId: preset.id,
    id: preset.id,
    name: preset.name,
    visual: { ...preset.visual }
  };
}

function paintProgressHud() {
  const { level, xpIntoLevel, xpToNext } = levelFromXp(progress.xp);
  els.levelVal.textContent = String(level);
  const pct = Math.min(1, xpIntoLevel / xpToNext);
  els.xpBar.style.transform = `scaleX(${pct})`;
  els.xpText.textContent = `${xpIntoLevel} / ${xpToNext} XP`;
  const mission = getMission(progress.activeMissionId || nextMissionId(progress) || 'plaza_briefing');
  els.missionTitle.textContent = mission?.title || 'Realm Cleared';
  let summary = mission?.summary || 'All missions complete — roam freely.';
  if (mission?.kind === 'collect') {
    summary += ` (${progress.relics}/${mission.collectNeed})`;
  }
  els.missionSummary.textContent = summary;
}

function showOverlay(which) {
  for (const key of ['welcome', 'avatar', 'missionPanel', 'result']) {
    const el = els[key];
    if (!el) continue;
    el.classList.toggle('hidden', key !== which);
  }
  const exploring = which == null && mode === 'explore';
  els.hud.hidden = !exploring;
  els.touchControls.hidden = !exploring;
  if (els.minimapWrap) els.minimapWrap.hidden = !exploring;
  if (els.zoomControls) els.zoomControls.hidden = !exploring;
  if (els.waypointHud && !exploring) els.waypointHud.hidden = true;
  const hudActions = $('hud-actions');
  if (hudActions) hudActions.hidden = !exploring;
  if (els.battleHud) els.battleHud.hidden = mode !== 'battle';
  const battleHint = $('battle-hint');
  if (battleHint) battleHint.hidden = mode !== 'battle';
}

function buildAvatarCards() {
  const grid = $('avatar-grid');
  if (!grid) return;
  grid.innerHTML = '';
  for (const preset of AVATAR_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'avatar-card';
    btn.dataset.id = preset.id;
    btn.innerHTML = `
      <strong>${preset.name}</strong>
      <span>${preset.blurb}</span>
      <i style="background:linear-gradient(135deg,#${preset.visual.outfit.toString(16).padStart(6,'0')},#${preset.visual.aura.toString(16).padStart(6,'0')})"></i>
    `;
    btn.addEventListener('click', () => selectPreset(preset.id));
    grid.appendChild(btn);
  }
}

function selectPreset(id) {
  const preset = getAvatarPreset(id);
  draftAvatar = {
    presetId: preset.id,
    id: preset.id,
    name: preset.name,
    visual: { ...preset.visual }
  };
  $('avatar-name').value = preset.name;
  $('hair-color').value = '#' + preset.visual.hair.toString(16).padStart(6, '0');
  $('outfit-color').value = '#' + preset.visual.outfit.toString(16).padStart(6, '0');
  $('aura-color').value = '#' + preset.visual.aura.toString(16).padStart(6, '0');
  document.querySelectorAll('.avatar-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.id === id);
  });
}

function hexInputToNum(v) {
  const s = String(v || '#ffffff').replace('#', '');
  return parseInt(s, 16) >>> 0;
}

function readDraftFromForm() {
  if (!draftAvatar) selectPreset(progress.avatarId || 'scout');
  draftAvatar.name = ($('avatar-name').value || draftAvatar.name || 'Traveler').slice(0, 24);
  draftAvatar.visual = {
    ...draftAvatar.visual,
    hair: hexInputToNum($('hair-color').value),
    outfit: hexInputToNum($('outfit-color').value),
    aura: hexInputToNum($('aura-color').value)
  };
  return draftAvatar;
}

async function spawnPlayerModel() {
  if (playerModel) {
    playerRoot.remove(playerModel.root);
    playerModel.dispose?.();
    playerModel = null;
  }
  const def = buildPlayerDef(currentAvatar());
  playerModel = buildRealmCharacter(def);
  playerRoot.add(playerModel.root);
  explorer?.setCharacter?.(playerModel);
}

async function startExplore() {
  mode = 'explore';
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  showOverlay(null);
  els.scene.hidden = false;
  els.battleScene.hidden = true;

  if (!scene) {
    scene = new THREE.Scene();
    const worldSize = runtime?.content?.world?.size || 800;
    camera = new THREE.PerspectiveCamera(55, 1, 0.1, Math.max(900, worldSize * 2.2));
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    els.scene.appendChild(renderer.domElement);

    world = createRealmWorld({
      scene,
      worldConfig: runtime?.content?.world || null
    });

    const spawn = progress.lastPosition || runtime?.content?.world?.spawn || { x: 0, z: 2 };
    playerRoot = new THREE.Group();
    playerRoot.position.set(
      spawn.x || 0,
      world.sampleHeight(spawn.x || 0, spawn.z || 2),
      spawn.z || 2
    );
    if (spawn.yaw) playerRoot.rotation.y = spawn.yaw;
    scene.add(playerRoot);

    explorer = createExplorer({ camera, playerRoot, world, character: null });
    explorer.bindStick(els.touchStick);
    explorer.bindInteract(els.touchInteract);
    explorer.bindJump?.($('touch-jump'));
    explorer.bindDescend?.($('touch-descend'));
    explorer.bindZoomControls?.({
      zoomInBtn: $('zoom-in'),
      zoomOutBtn: $('zoom-out'),
      labelEl: $('zoom-label')
    });
    explorer.syncCameraToFacing?.();
    explorer.bindNavSurface?.(renderer.domElement);
    if (!unlockBrowserZoom) unlockBrowserZoom = lockBrowserZoom();

    minimap = createMinimap(els.minimapCanvas, {
      worldSize: world.size || 800,
      viewRadius: 120,
      getPlayer: () => playerRoot
        ? { x: playerRoot.position.x, z: playerRoot.position.z }
        : null,
      getYaw: () => explorer?.getYaw?.() ?? 0,
      getFacing: () => explorer?.getFacing?.() ?? playerRoot?.rotation.y ?? 0,
      getDestination: () => {
        const mission = getMission(progress.activeMissionId || nextMissionId(progress));
        return resolveMissionDestination(mission, world);
      },
      onTapWorld: (x, z) => {
        explorer?.setNavTarget?.(x, z);
        toast('Moving to map pin…');
      }
    });

    // Whole minimap chrome is tappable (canvas + padding)
    els.minimapWrap?.addEventListener('pointerdown', (e) => {
      if (!explorer || mode !== 'explore') return;
      if (e.target?.closest?.('button')) return;
      e.preventDefault();
      e.stopPropagation();
      const worldPt = minimap?.worldFromEvent?.(e);
      if (worldPt) {
        explorer.setNavTarget(worldPt.x, worldPt.z);
        toast('Moving to map pin…');
      }
    }, { passive: false, capture: true });

    // Optional Google Photorealistic 3D Tiles preview (API key required)
    tryCreateGoogleTilesLayer({
      scene,
      camera,
      renderer,
      key: resolveGoogleMapsKey()
    }).then((layer) => {
      googleTiles = layer;
      if (layer?.message) toast(layer.message);
    });

    runtime?.spawnLocalPlayer({
      avatar: currentAvatar(),
      transform: {
        x: playerRoot.position.x,
        y: playerRoot.position.y,
        z: playerRoot.position.z,
        yaw: playerRoot.rotation.y
      }
    });
    runtime?.chunks.setFocus(playerRoot.position.x, playerRoot.position.z);

    window.addEventListener('resize', resizeExplore);
  }

  await spawnPlayerModel();
  paintProgressHud();
  resizeExplore();
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(exploreFrame);
  const netMode = runtime?.config?.netMode || 'solo';
  toast(netMode === 'solo'
    ? 'Explore the realm — press E near markers'
    : `Online mode: ${netMode}`);
}

function resizeExplore() {
  if (!renderer || !camera) return;
  const w = els.scene.clientWidth || window.innerWidth;
  const h = els.scene.clientHeight || window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

function advanceMission(mission, extra = {}) {
  progress = completeMission(progress, mission.id);
  progress = awardXp(progress, mission.xp || 0);
  if (mission.unlocks) progress.activeMissionId = mission.unlocks;
  else progress.activeMissionId = nextMissionId(progress);
  Object.assign(progress.flags, extra.flags || {});
  progress = saveProgress(progress);
  runtime?.bus.emit(RealmEvents.MISSION_COMPLETE, { missionId: mission.id, progress });
  runtime?.bus.emit(RealmEvents.PROGRESS, progress);
  paintProgressHud();
  const lvl = levelFromXp(progress.xp).level;
  toast(`Mission complete! +${mission.xp} XP · Level ${lvl}`);
}

function tryInteract() {
  const mission = getMission(progress.activeMissionId);
  if (!mission || progress.completedMissions.includes(mission.id)) {
    // Still allow relic pickup / free roam flavor
  }

  // Relics
  const relic = explorer.nearestRelic(world.relics);
  if (relic) {
    relic.userData.taken = true;
    relic.visible = false;
    progress.relics += 1;
    progress = saveProgress(progress);
    toast(`Relic found (${progress.relics})`);
    if (mission?.kind === 'collect' && progress.relics >= mission.collectNeed) {
      advanceMission(mission);
    }
    paintProgressHud();
    return;
  }

  const hit = explorer.nearestMarker(world.markers, 12);
  if (!hit) {
    toast('Nothing to interact with nearby');
    return;
  }
  const id = hit.marker.userData.id;

  if (mission?.kind === 'talk' && mission.targetId === id) {
    advanceMission(mission);
    return;
  }
  if (mission?.kind === 'reach' && mission.targetId === id) {
    advanceMission(mission);
    return;
  }

  const bossId = hit.marker.userData.bossId
    || ({ boss_city: 'city_echo', boss_forest: 'forest_echo', boss_peak: 'peak_echo' })[id]
    || null;
  if (bossId) {
    runtime?.net.sendIntent({ type: 'interact', targetId: id, bossId });
    const bossMission = MISSIONS.find((m) => m.bossId === bossId);
    if (bossMission && progress.activeMissionId === bossMission.id) {
      beginBattle(bossId);
      return;
    }
    if (bossMission && progress.completedMissions.includes(bossMission.id)) {
      toast('Echo already defeated — rematch from Missions');
      return;
    }
    toast('This echo awakens later in your mission path');
    return;
  }

  toast(hit.marker.userData.label || 'Landmark');
}

function syncRemotePresence() {
  if (!runtime || !scene || !runtime.config.features.remoteAvatars) return;
  const remotes = runtime.entities.withTag('remote');
  const seen = new Set();
  for (const ent of remotes) {
    seen.add(ent.id);
    let root = remoteRoots.get(ent.id);
    if (!root) {
      root = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.35, 0.9, 4, 8),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.6 })
      );
      body.position.y = 1.1;
      root.add(body);
      scene.add(root);
      remoteRoots.set(ent.id, root);
    }
    const t = ent.components.transform || {};
    root.position.set(t.x || 0, world.sampleHeight(t.x || 0, t.z || 0), t.z || 0);
    root.rotation.y = t.yaw || 0;
  }
  for (const [id, root] of remoteRoots) {
    if (!seen.has(id)) {
      scene.remove(root);
      remoteRoots.delete(id);
    }
  }
}

function exploreFrame(now) {
  if (mode !== 'explore') return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const input = explorer.update(dt);
  world.update(now * 0.001);
  googleTiles?.update?.();

  if (input.flyToggled) {
    toast(explorer.isFlying?.()
      ? 'Flying — keep holding Jump/Space to stay up · release to land'
      : 'Landed');
  }
  if (input.zoomChanged) {
    toast(`Camera · ${input.zoomLabel || explorer.getZoom?.()?.label || 'view'}`);
  }
  if (input.navSet) {
    toast('Moving to tapped point…');
  }
  const flyTag = $('fly-tag');
  if (flyTag) flyTag.hidden = !explorer.isFlying?.();

  // Minimap + waypoint: player + mission destination
  const mission = getMission(progress.activeMissionId || nextMissionId(progress));
  const dest = resolveMissionDestination(mission, world);
  if (els.minimapDestLabel) {
    els.minimapDestLabel.textContent = dest?.label || 'Free roam';
  }
  minimap?.update?.(dt);

  // Auto-pickup relics when close (collect missions feel less fiddly)
  if (mission?.kind === 'collect' && world?.relics) {
    const autoRelic = explorer.nearestRelic(world.relics, 6);
    if (autoRelic && !autoRelic.userData.taken) {
      autoRelic.userData.taken = true;
      autoRelic.visible = false;
      progress.relics += 1;
      progress = saveProgress(progress);
      toast(`Relic found (${progress.relics})`);
      if (progress.relics >= (mission.collectNeed || 3)) advanceMission(mission);
      paintProgressHud();
    }
  }

  // Highlight active mission beacon + on-screen compass
  if (world?.markers) {
    for (const m of Object.values(world.markers)) {
      const isActive = !!(dest && Math.hypot(m.position.x - dest.x, m.position.z - dest.z) < 1.5);
      m.userData.activeTarget = isActive;
    }
  }
  if (dest && playerRoot && els.waypointHud) {
    const dx = dest.x - playerRoot.position.x;
    const dz = dest.z - playerRoot.position.z;
    const destDist = Math.hypot(dx, dz);
    // Bearing in avatar space: +Z forward at rotation.y = 0
    const faceYaw = explorer.getFacing?.() ?? playerRoot.rotation.y ?? 0;
    const bearing = Math.atan2(dx, dz);
    let rel = bearing - faceYaw;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    els.waypointHud.hidden = false;
    if (els.waypointArrow) {
      els.waypointArrow.style.transform = `rotate(${(rel * 180) / Math.PI}deg)`;
    }
    if (els.waypointName) els.waypointName.textContent = dest.label || 'Goal';
    if (els.waypointDist) {
      const ahead = Math.sin(faceYaw) * dx + Math.cos(faceYaw) * dz >= 0;
      if (destDist < 12) {
        els.waypointDist.textContent = mission?.kind === 'reach' ? 'Arrive · auto' : 'Nearby · press E';
      } else {
        const dir =
          Math.abs(rel) < 0.4 ? 'ahead'
            : Math.abs(rel) > 2.6 ? 'behind'
              : rel > 0 ? 'right' : 'left';
        els.waypointDist.textContent = `${destDist.toFixed(0)} u · ${dir}`;
      }
    }
    // Auto-complete reach missions when close enough
    if (
      mission?.kind === 'reach'
      && destDist < 12
      && progress.activeMissionId === mission.id
      && !progress.completedMissions.includes(mission.id)
    ) {
      advanceMission(mission);
    }
  } else if (els.waypointHud) {
    els.waypointHud.hidden = true;
  }

  // Publish move intents + chunk interest for future multiplayer AoI
  runtime?.publishLocalMove(
    {
      x: playerRoot.position.x,
      y: playerRoot.position.y,
      z: playerRoot.position.z,
      yaw: playerRoot.rotation.y
    },
    {
      moving: !!playerRoot.userData.moving,
      anim: playerRoot.userData.flying
        ? 'fly'
        : (playerRoot.userData.sprint ? 'run' : (playerRoot.userData.moving ? 'walk' : 'idle'))
    }
  );
  syncRemotePresence();

  positionSaveAcc += dt;
  if (positionSaveAcc > 5) {
    positionSaveAcc = 0;
    progress = saveLastPosition(progress, {
      x: playerRoot.position.x,
      y: playerRoot.position.y,
      z: playerRoot.position.z,
      yaw: playerRoot.rotation.y
    });
  }

  const biome = dominantBiome(playerRoot.position.x, playerRoot.position.z);
  els.biomeTag.textContent = biome.toUpperCase();
  const alt = Math.max(0, playerRoot.position.y - world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
  if (explorer.isFlying?.() && alt > 2) {
    els.biomeTag.title = `Altitude ${alt.toFixed(0)} u`;
  } else {
    els.biomeTag.title = '';
  }

  const near = explorer.nearestMarker(world.markers, 12) || (explorer.nearestRelic(world.relics) ? { marker: { userData: { label: 'Relic' } } } : null);
  if (near) {
    els.prompt.hidden = false;
    els.prompt.textContent = `E · ${near.marker?.userData?.label || 'Interact'}`;
    // Avoid stacking with the nearby waypoint chip
    if (els.waypointHud) els.waypointHud.hidden = true;
  } else {
    els.prompt.hidden = true;
  }

  if (input.interactPressed) tryInteract();

  renderer.render(scene, camera);
  raf = requestAnimationFrame(exploreFrame);
}

async function beginBattle(bossId) {
  mode = 'battle';
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  runtime?.bus.emit(RealmEvents.BATTLE_START, { bossId });
  runtime?.net.sendIntent({ type: 'battle', bossId, op: 'challenge' });
  cancelAnimationFrame(raf);
  els.scene.hidden = true;
  els.battleScene.hidden = false;
  els.hud.hidden = true;
  els.touchControls.hidden = true;
  if (els.minimapWrap) els.minimapWrap.hidden = true;
  if (els.zoomControls) els.zoomControls.hidden = true;
  if (els.waypointHud) els.waypointHud.hidden = true;
  if (els.prompt) els.prompt.hidden = true;
  const hudActions = $('hud-actions');
  if (hudActions) hudActions.hidden = true;
  showOverlay(null);

  const hud = {
    root: els.battleHud,
    p1Name: $('bp1-name'),
    p2Name: $('bp2-name'),
    sub1: $('bp1-sub'),
    sub2: $('bp2-sub'),
    p1Hp: $('bp1-hp'),
    p2Hp: $('bp2-hp'),
    p1En: $('bp1-en'),
    p2En: $('bp2-en'),
    p1HpVal: $('bp1-hp-val'),
    p2HpVal: $('bp2-hp-val'),
    timer: $('btimer')
  };

  let outcome;
  try {
    outcome = await runRealmBattle({
      hostEl: els.battleScene,
      hud,
      bossId,
      avatar: currentAvatar(),
      onStatus: toast
    });
  } catch (err) {
    console.error(err);
    toast('Battle failed to start — returning to explore');
    await startExplore();
    return;
  }

  mode = 'result';
  runtime?.bus.emit(RealmEvents.BATTLE_END, outcome);
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  els.battleScene.hidden = true;
  const title = $('result-title');
  const body = $('result-body');
  if (outcome.result === 'win') {
    title.textContent = 'Victory';
    body.textContent = `You defeated ${outcome.foeName}. The realm grows stronger with you.`;
    const boss = REALM_BOSSES.find((b) => b.id === bossId);
    const mission = MISSIONS.find((m) => m.bossId === bossId);
    progress.wins += 1;
    if (mission && !progress.completedMissions.includes(mission.id)) {
      advanceMission(mission);
    } else if (boss) {
      progress = awardXp(progress, boss.xpReward);
      paintProgressHud();
    }
    progress = saveProgress(progress);
  } else if (outcome.result === 'draw') {
    title.textContent = 'Draw';
    body.textContent = 'Evenly matched — train in the world and try again.';
  } else {
    title.textContent = 'Defeated';
    body.textContent = 'Fall back, gather strength in the biomes, then challenge the echo again.';
  }
  showOverlay('result');
}

function paintMissionList() {
  const list = $('mission-list');
  if (!list) return;
  list.innerHTML = '';
  for (const m of MISSIONS) {
    const done = progress.completedMissions.includes(m.id);
    const active = progress.activeMissionId === m.id;
    const li = document.createElement('li');
    li.className = done ? 'done' : active ? 'active' : 'locked';
    li.innerHTML = `<strong>${m.title}</strong><span>${m.summary}</span>`;
    list.appendChild(li);
  }
}

function openAvatarOverlay({ fromExplore = false } = {}) {
  if (fromExplore) {
    cancelAnimationFrame(raf);
    mode = 'avatar';
  }
  buildAvatarCards();
  selectPreset(progress.customAvatar?.presetId || progress.avatarId || 'scout');
  if (progress.customAvatar) {
    draftAvatar = { ...progress.customAvatar, visual: { ...progress.customAvatar.visual } };
    $('avatar-name').value = draftAvatar.name;
    const hair = draftAvatar.visual.hair;
    const outfit = draftAvatar.visual.outfit;
    const aura = draftAvatar.visual.aura;
    $('hair-color').value = '#' + (typeof hair === 'number' ? hair.toString(16) : String(hair).replace('#', '')).padStart(6, '0');
    $('outfit-color').value = '#' + (typeof outfit === 'number' ? outfit.toString(16) : String(outfit).replace('#', '')).padStart(6, '0');
    $('aura-color').value = '#' + (typeof aura === 'number' ? aura.toString(16) : String(aura).replace('#', '')).padStart(6, '0');
  }
  const saveBtn = $('save-avatar');
  if (saveBtn) {
    saveBtn.textContent = fromExplore || mode === 'explore' || scene
      ? 'Save avatar'
      : 'Save & enter realm';
  }
  const cancelBtn = $('cancel-avatar');
  if (cancelBtn) {
    cancelBtn.hidden = false;
    cancelBtn.textContent = scene ? 'Back to realm' : 'Back';
  }
  showOverlay('avatar');
}

function closeAvatarOverlay() {
  if (scene && (mode === 'avatar' || mode === 'explore')) {
    mode = 'explore';
    showOverlay(null);
    last = performance.now();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(exploreFrame);
    return;
  }
  mode = 'boot';
  showOverlay('welcome');
}

function wireUi() {
  $('enter-avatar')?.addEventListener('click', () => {
    openAvatarOverlay({ fromExplore: false });
  });

  $('save-avatar')?.addEventListener('click', async () => {
    const saveBtn = $('save-avatar');
    if (saveBtn) {
      saveBtn.disabled = true;
      saveBtn.textContent = 'Saving…';
    }
    try {
      const avatar = readDraftFromForm();
      progress.avatarId = avatar.presetId;
      progress.customAvatar = avatar;
      progress = saveProgress(progress);
      const returning = !!scene;
    showOverlay(null);
      await startExplore();
      toast(returning ? 'Avatar saved' : 'Welcome to the realm');
    } catch (err) {
      console.error(err);
      toast('Could not save avatar — try again');
      showOverlay('avatar');
    } finally {
      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = scene ? 'Save avatar' : 'Save & enter realm';
      }
    }
  });

  $('cancel-avatar')?.addEventListener('click', () => {
    closeAvatarOverlay();
  });

  const openMissions = () => {
    paintMissionList();
    showOverlay('missionPanel');
  };
  $('open-missions-welcome')?.addEventListener('click', openMissions);
  $('open-missions-hud')?.addEventListener('click', openMissions);
  $('close-missions')?.addEventListener('click', () => {
    if (mode === 'explore' || scene) {
      mode = 'explore';
      showOverlay(null);
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(exploreFrame);
    } else {
      showOverlay('welcome');
    }
  });

  $('resume-explore')?.addEventListener('click', async () => {
    showOverlay(null);
    await startExplore();
  });

  $('reset-progress')?.addEventListener('click', () => {
    if (!confirm('Reset Realm Quest progress?')) return;
    progress = resetProgress();
    paintProgressHud();
    toast('Progress reset');
    showOverlay('welcome');
  });

  $('open-avatar-ingame')?.addEventListener('click', () => {
    openAvatarOverlay({ fromExplore: true });
  });
}

async function boot() {
  if (!unlockBrowserZoom) unlockBrowserZoom = lockBrowserZoom();
  wireUi();
  try {
    runtime = await createRealmRuntime();
    hydrateMissions(runtime.content.missions);
    hydrateRoster({
      avatars: runtime.content.avatars,
      bosses: runtime.content.bosses
    });
    await runtime.start();
    runtime.bus.on(RealmEvents.NET_STATUS, (payload) => {
      if (payload?.status === 'unavailable') {
        toast(payload.message || 'Multiplayer unavailable — solo mode active');
      }
    });
  } catch (err) {
    console.error('Realm runtime failed to start', err);
    toast('Runtime fallback — limited content');
  }

  paintProgressHud();
  showOverlay('welcome');
  const { level } = levelFromXp(progress.xp);
  $('welcome-level').textContent = String(level);
  $('welcome-mission').textContent = getMission(progress.activeMissionId)?.title || 'Complete';
}

boot();
