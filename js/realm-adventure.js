// Realm Quest — open-world adventure with avatar creation + mission boss fights.
// Presentation layer on top of js/realm runtime (entities, chunks, net, content).
import * as THREE from './vendor/three/three.module.min.js';
import { resolutionBudget } from './realm-graphics.js';
import {loadModel} from './realm-cast.js?phase2';
import { prefersSplatZone, createSplatZone } from './realm-splat-zone.js';
import { createRealmWorld, dominantBiome } from './realm-world.js?phase2';
import { createExplorer, frameDelta, substepSimulation, HIT_STOP_SEC, HIT_TEXT_MS } from './realm-explore.js?phase2';
import { runRealmBattle } from './realm-battle.js?cast2';
import { MISSIONS, getMission, resumeCampaign, finishMission, canDuel, pickRelic, hydrateMissions } from './realm-missions.js?phase1';
import {
  loadProgress, saveProgress, awardXp, levelFromXp, resetProgress,
  saveLastPosition
} from './realm-progress.js?phase1';
import {
  AVATAR_PRESETS, getAvatarPreset, buildPlayerDef, REALM_BOSSES, hydrateRoster
} from './realm-roster.js?cast2';
import { createRealmRuntime, RealmEvents } from './realm/runtime.js?cast2';
import { tryCreateGoogleTilesLayer, resolveGoogleMapsKey } from './realm-google-tiles.js';
import { createMinimap, resolveMissionDestination, viewBearing } from './realm-minimap.js';
import { lockBrowserZoom } from './realm-browser-zoom.js';
import { sfx, unlockAudio } from './realm-audio.js';
import {
  tutorialSkipped, tutorialStep, tutorialInfo, tutorialCopy, nextTutorialStep, markTutorial, exploreStart,
  placeTrainingDummyClear
} from './realm-tutorial.js?phase1';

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
let resolution = null;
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
let explorePaused = false;
let flyLessonDist = 0;
let hitStopLeft = 0;
let playWanted = false;
let bootPromise = null;
let bootError = null;
const sparkles = [];

function toast(msg) {
  if (!els.toast) return;
  clearTimeout(toast._t);
  if (!msg) {
    els.toast.classList.remove('show');
    return;
  }
  els.toast.textContent = msg;
  const lesson = $('tutorial');
  els.toast.style.top = lesson && !lesson.hidden ? '210px' : '';
  els.toast.classList.add('show');
  toast._t = setTimeout(() => els.toast.classList.remove('show'), 2200);
  runtime?.bus.emit(RealmEvents.TOAST, { message: msg });
}

function floatText(text, cls, ms = 1200) {
  const host = document.querySelector('.realm-game');
  if (!host) return;
  const el = document.createElement('div');
  el.className = `pop-float ${cls || ''}`;
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function lessonUsesTouch() {
  const touch = document.getElementById('touch-controls');
  if (touch && !touch.hidden && getComputedStyle(touch).display !== 'none') return true;
  return !!window.matchMedia?.('(pointer: coarse)')?.matches;
}

function grantXp(amount) {
  const before = levelFromXp(progress.xp).level;
  progress = awardXp(progress, amount);
  return rewardFeedback(amount, before);
}

function rewardFeedback(amount, before) {
  const after = levelFromXp(progress.xp).level;
  floatText(`+${amount} XP`, 'xp-pop');
  sfx.xp();
  if (after > before) {
    floatText(`Level ${after}!`, 'level-pop');
    sfx.level();
  }
  paintProgressHud();
  runtime?.bus.emit(RealmEvents.PROGRESS, progress);
  return progress;
}

function contactFlash(x, y, z) {
  if (!scene) return;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xfff7ed, transparent: true, opacity: 0.95 })
  );
  mesh.position.set(x, y, z);
  scene.add(mesh);
  sparkles.push({ mesh, vx: 0, vy: 0.2, vz: 0, life: 0.12 });
}

function burst(x, y, z, color = 0xfde68a) {
  if (!scene) return;
  for (let i = 0; i < 8; i++) {
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 5, 4),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 })
    );
    mesh.position.set(x, y, z);
    scene.add(mesh);
    sparkles.push({
      mesh,
      vx: (Math.random() - 0.5) * 3.5,
      vy: 1.8 + Math.random() * 2.4,
      vz: (Math.random() - 0.5) * 3.5,
      life: 0.55
    });
  }
}

function paintTutorial() {
  const banner = $('tutorial');
  if (!banner) return;
  const show = mode === 'explore' && !explorePaused && !tutorialSkipped(progress) && !inClearing;
  banner.hidden = !show;
  if (world?.tutorialRing) {
    const walking = show && tutorialStep(progress) === 'walk';
    world.tutorialRing.visible = walking;
    world.ringPost.visible = walking;
  }
  els.missionTitle.hidden = els.missionSummary.hidden = show;
  if (!show) return;
  const stepId = tutorialStep(progress);
  const info = tutorialInfo(stepId);
  const kicker = $('tutorial-kicker');
  const title = $('tutorial-title');
  const body = $('tutorial-body');
  if (kicker) kicker.textContent = info.kicker;
  if (title) title.textContent = info.title;
  if (body) body.textContent = tutorialCopy(stepId, lessonUsesTouch());
}

function placeDummyAhead() {
  const dummy = world?.trainingDummy;
  if (!dummy || !explorer || !playerRoot) return;
  const yaw = explorer.getYaw?.() ?? Math.PI;
  const hits = dummy.userData.hits || 0;
  placeTrainingDummyClear(
    dummy,
    { x: playerRoot.position.x, z: playerRoot.position.z },
    yaw,
    (x, z) => (world.groundY ? world.groundY(x, z) : 0),
    (x, z, y) => world.collision?.overlaps?.(x, z, y, 0.7)
  );
  if (!hits) {
    dummy.userData.maxHp = dummy.userData.maxHp || 3;
    dummy.userData.hp = dummy.userData.maxHp;
    dummy.userData.hits = 0;
  }
  const fill = dummy.getObjectByName('dummyHpFill');
  if (fill && !hits) {
    fill.scale.x = 1;
    fill.material?.color?.setHex(0x4ade80);
  }
}

function advanceTutorial() {
  const next = nextTutorialStep(tutorialStep(progress));
  if (next === 'dummy') placeDummyAhead();
  if (!next) {
    progress = markTutorial(progress, 'done', true);
    progress = saveProgress(progress);
    sfx.level();
    faceActiveGoal();
    toast('Lesson done. Follow the arrow to the Realm Guide.');
  } else {
    progress = markTutorial(progress, next, false);
    progress = saveProgress(progress);
    sfx.ui();
  }
  paintTutorial();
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

function missionSummary(mission) {
  if (!mission) return 'All missions complete. Explore freely or replay a duel.';
  if (mission.kind === 'collect') return inClearing || splatDisabled
    ? 'Walk up to the glowing relics.' : 'Enter the Forest Gate or find relics in the painted forest.';
  if (mission.id === 'lake_crossing') return 'Reach the western lake dock.';
  return lessonUsesTouch() ? mission.summary.replace('Press J', 'Tap PUNCH') : mission.summary;
}

function paintProgressHud() {
  const { level, xpIntoLevel, xpToNext } = levelFromXp(progress.xp);
  els.levelVal.textContent = String(level);
  const pct = Math.min(1, xpIntoLevel / xpToNext);
  els.xpBar.style.transform = `scaleX(${pct})`;
  els.xpText.textContent = `${xpIntoLevel} / ${xpToNext} XP`;
  const mission = getMission(progress.activeMissionId);
  els.missionTitle.textContent = mission?.title || 'Realm Cleared';
  let summary = missionSummary(mission);
  if (inClearing && mission?.kind !== 'collect') {
    els.missionTitle.textContent = 'Exit the clearing';
    summary = 'Walk into the gold ring to return.';
  }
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
  grid.replaceChildren();
  for (const preset of AVATAR_PRESETS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'avatar-card';
    btn.dataset.id = preset.id;
    const figure = preset.visual?.figure === 'feminine' ? 'Female' : 'Male';
    const tag = preset.tag || figure;
    btn.innerHTML = `
      <strong>${preset.name}</strong>
      <span>${preset.blurb}</span>
      <em class="avatar-figure">${tag}</em>
      <i style="background:linear-gradient(135deg,${colorToCssHex(preset.visual.outfit)},${colorToCssHex(preset.visual.aura)})"></i>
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
  $('hair-color').value = colorToCssHex(preset.visual.hair);
  $('outfit-color').value = colorToCssHex(preset.visual.outfit);
  $('aura-color').value = colorToCssHex(preset.visual.aura);
  document.querySelectorAll('.avatar-card').forEach((c) => {
    c.classList.toggle('selected', c.dataset.id === id);
  });
}

function hexInputToNum(v) {
  const s = String(v || '#ffffff').replace('#', '');
  return parseInt(s, 16) >>> 0;
}

function colorToCssHex(v) {
  if (typeof v === 'string' && /^#?[0-9a-fA-F]{6}$/.test(v.trim())) {
    return '#' + v.trim().replace('#', '');
  }
  const n = typeof v === 'number' ? (v >>> 0) : hexInputToNum(v);
  return `#${n.toString(16).padStart(6, '0')}`;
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

let heroGeneration = 0;
let dawnOn = false;
let exploreSnapshot = null;
let clearing = null;
let inClearing = false;
let outsideClearing = null;
let clearingFrames = [];
let splatDisabled = false;
let openingClearing = false;
const energyBolts = [];

function captureExploreSnapshot() {
  if (!playerRoot || !explorer) return;
  exploreSnapshot = {
    x: playerRoot.position.x,
    y: playerRoot.position.y,
    z: playerRoot.position.z,
    rotY: playerRoot.rotation.y,
    yaw: explorer.getYaw?.() ?? Math.PI
  };
}

function clearLingeringFx() {
  for (let i = energyBolts.length - 1; i >= 0; i--) {
    const bolt = energyBolts[i];
    bolt.mesh?.removeFromParent?.();
    bolt.mesh?.geometry?.dispose();
    bolt.mesh?.material?.dispose?.();
    energyBolts.splice(i, 1);
  }
  document.querySelectorAll('.pop-float').forEach((el) => el.remove());
  playerModel?.setPower?.(false);
  dawnOn = false;
}

function restoreExploreSnapshot() {
  if (!exploreSnapshot || !playerRoot || !explorer) return;
  const snap = exploreSnapshot;
  exploreSnapshot = null;
  clearLingeringFx();
  playerRoot.rotation.set(0, snap.rotY || 0, 0);
  playerRoot.position.set(snap.x, snap.y, snap.z);
  if (camera) camera.up.set(0, 1, 0);
  explorer.setYaw?.(snap.yaw);
  const blocked = world?.collision?.overlaps?.(snap.x, snap.z, snap.y, 0.5);
  if (blocked) explorer.resetView?.();
}

function attachRealmGuide() {
  const marker = world?.markers?.guide;
  if (!marker || marker.userData.guideLoaded) return;
  marker.userData.guideLoaded = true;
  for (const key of ['beam', 'orb', 'tip']) {
    if (marker.userData[key]) marker.userData[key].visible = false;
  }
  const stand = marker.getObjectByName('realm-guide');
  if (stand) stand.visible = false;
  const pia = {
    name: 'Pia Brook',
    visual: {
      figure: 'feminine',
      hairStyle: 'bob',
      outfitStyle: 'default',
      hair: 0x593314,
      skin: 0xd9a37a,
      outfit: 0x3393b8,
      pants: 0xf3ead8,
      boots: 0x5c4636,
      accent: 0xe8b84a,
      aura: 0x7dd3fc,
      eyeColor: 0x3f5f86,
      height: 1.55,
      model: 'glb',
      glb: 'assets/realm/cast/pia_brook.glb'
    }
  };
  const groundY = marker.position.y;
  const spot = new THREE.Vector3(marker.position.x, groundY + 0.02, marker.position.z - 2.6);
  const place = (hero) => {
    hero.root.traverse(obj => { obj.castShadow = false; });
    hero.root.position.copy(spot);
    hero.root.rotation.y = Math.PI;
    hero.root.visible = true;
    scene.add(hero.root);
    marker.userData.guideAvatar = hero;
  };
  loadModel(pia).then(place).catch(err => {
    console.error('Could not load the Realm Guide', err);
    toast('Guide model unavailable. Reload to retry.');
  });
}

function launchEnergyBlast() {
  if (!scene || !playerRoot) return;
  const yaw = explorer?.getYaw?.() ?? (playerRoot.rotation.y + Math.PI);
  const fx = -Math.sin(yaw);
  const fz = -Math.cos(yaw);
  const bolt = new THREE.Mesh(
    new THREE.SphereGeometry(0.28, 14, 10),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.95 })
  );
  bolt.position.set(
    playerRoot.position.x + fx * 1.5,
    playerRoot.position.y + 1.25,
    playerRoot.position.z + fz * 1.5
  );
  scene.add(bolt);
  energyBolts.push({ mesh: bolt, vx: fx * 16, vz: fz * 16, life: 1 });
}

function publishHeroDebug() {
  const params = new URLSearchParams(location.search);
  if (!params.has('shot') && !params.has('debug')) return;
  window.__realmDebug = {
    get camera() { return camera; },
    get renderer() { return renderer; },
    get scene() { return scene; },
    get hero() { return playerModel; },
    get playerRoot() { return playerRoot; },
    get world() { return world; },
    get explorer() { return explorer; },
    get inClearing() { return inClearing; },
    get hitStopLeft() { return hitStopLeft; }
  };
}

async function spawnPlayerModel() {
  const generation = ++heroGeneration;
  const def = buildPlayerDef(currentAvatar());
  const next = await loadModel(def);
  if (generation !== heroGeneration) {
    next.dispose();
    return;
  }
  playerModel?.root.removeFromParent();
  playerModel?.dispose();
  playerModel = next;
  next.root.traverse(obj => { obj.castShadow = false; });
  playerRoot.add(next.root);
  explorer?.setCharacter?.(next);
  publishHeroDebug();
}

function paintWelcomeCard() {
  const { level } = levelFromXp(progress.xp);
  const levelEl = $('welcome-level');
  const missionEl = $('welcome-mission');
  if (levelEl) levelEl.textContent = String(level);
  if (missionEl) missionEl.textContent = getMission(progress.activeMissionId)?.title || 'Complete';
}

let explorePromise = null;
function startExploreOnce() {
  if (!explorePromise) {
    explorePromise = startExplore().catch((err) => {
      explorePromise = null;
      throw err;
    });
  }
  return explorePromise;
}

async function startExplore() {
  hideBootError();
  const returning = !!scene;
  mode = 'explore';
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  showOverlay(null);
  els.scene.hidden = false;
  els.battleScene.hidden = true;

  if (!scene) {
    scene = new THREE.Scene();
    const worldSize = runtime?.content?.world?.size || 800;
    camera = new THREE.PerspectiveCamera(55, 1, 0.1, Math.max(900, worldSize * 2.2));
    renderer = new THREE.WebGLRenderer({ antialias: !matchMedia('(pointer: coarse)').matches });
    const gl = renderer.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const software = info && /swiftshader|llvmpipe|software/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
    resolution = resolutionBudget(devicePixelRatio, software);
    renderer.setPixelRatio(resolution.ratio);
    renderer.domElement.setAttribute('aria-label', 'Realm Quest exploration. Walk to the destination shown in the waypoint.');
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = software ? THREE.BasicShadowMap : THREE.PCFSoftShadowMap;
    els.scene.appendChild(renderer.domElement);

    const loading = $('loading-overlay');
    const loadingBar = $('loading-bar');
    const loadingLabel = $('loading-label');
    if (loading) {
      loading.classList.remove('hidden');
      loading.hidden = false;
    }
    world = await createRealmWorld({
      scene,
      worldConfig: runtime?.content?.world || null,
      onProgress: (amount, text) => {
        if (loadingBar) loadingBar.style.transform = `scaleX(${Math.max(0.04, Math.min(1, amount))})`;
        if (loadingLabel) loadingLabel.textContent = text || 'Building the realm';
      }
    });
    showLoading('Loading your avatar', 0.96);

    const startMission = getMission(progress.activeMissionId);
    syncRelics(world);
    const startMarker = resolveMissionDestination(startMission, world);
    const spawn = exploreStart(
      progress,
      progress.lastPosition,
      runtime?.content?.world?.spawn,
      startMission?.kind === 'reach' ? null : startMarker,
      world.playRadius
    );
    playerRoot = new THREE.Group();
    const sx = spawn.x || 0;
    const sz = spawn.z ?? -2;
    playerRoot.position.set(sx, world.groundY ? world.groundY(sx, sz) : world.sampleHeight(sx, sz), sz);
    if (spawn.yaw) playerRoot.rotation.y = spawn.yaw;
    scene.add(playerRoot);

    explorer = createExplorer({
      camera,
      playerRoot,
      world,
      character: null,
      hooks: {
        onSwing: (id) => {
          sfx.swing();
          if (id === 'special') launchEnergyBlast();
        },
        onDawn: () => {
          dawnOn = !dawnOn;
          playerModel?.setPower?.(dawnOn);
          toast(dawnOn ? (lessonUsesTouch() ? 'Tap DAWN again to rest.' : 'Dawn Form. Press G again to rest.') : 'Dawn Form faded.');
        },
        onJump: () => sfx.jump(),
        onLand: () => sfx.land(),
        onFlyStart: () => sfx.fly(),
        onMelee: (hit) => {
          const dummy = world.trainingDummy;
          const dx = (dummy?.position.x || 0) - hit.x;
          const dz = (dummy?.position.z || 0) - hit.z;
          const dist = Math.hypot(dx, dz);
          if (dummy && dist < (hit.reach || 2.6) + 0.8) {
            const dealt = 1;
            dummy.userData.hits = (dummy.userData.hits || 0) + 1;
            dummy.userData.hp = Math.max(0, (dummy.userData.maxHp || 3) - (dummy.userData.hits));
            dummy.rotation.z = (Math.random() - 0.5) * 0.6;
            const fill = dummy.getObjectByName('dummyHpFill');
            const ratio = Math.max(0, dummy.userData.hp / (dummy.userData.maxHp || 3));
            if (fill) {
              fill.scale.x = Math.max(0.04, ratio);
              const green = ratio > 0.55 ? 0x4ade80 : ratio > 0.28 ? 0xfbbf24 : 0xf87171;
              fill.material?.color?.setHex(green);
            }
            burst(dummy.position.x, dummy.position.y + 1.7, dummy.position.z, 0xfff7ed);
            contactFlash(dummy.position.x, dummy.position.y + 1.35, dummy.position.z);
            floatText(`-${dealt}`, 'hit-pop', HIT_TEXT_MS);
            sfx.hit();
            explorer?.bumpShake?.();
            hitStopLeft = HIT_STOP_SEC;
          }
        }
      }
    });
    explorer.bindStick(els.touchStick);
    explorer.bindInteract(els.touchInteract);
    explorer.bindAttack?.($('touch-attack'));
    explorer.bindJump?.($('touch-jump'));
    $('touch-kick')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      explorer?.queueAttack?.('kick');
    });
    $('touch-blast')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      explorer?.queueAttack?.('special');
    });
    $('touch-dawn')?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dawnOn = !dawnOn;
      playerModel?.setPower?.(dawnOn);
      toast(dawnOn ? 'Dawn Form. Tap DAWN again to rest.' : 'Dawn Form faded.');
    });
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
      getYaw: () => explorer?.getYaw?.() ?? Math.PI,
      getFacing: () => explorer?.getFacing?.() ?? playerRoot?.rotation.y ?? 0,
      getViewRadius: () => (inClearing ? 16 : 120),
      getDestination: () => currentDestination(),
      getPins: () => {
        if (inClearing && clearing?.world?.markers?.exit) {
          const exit = clearing.world.markers.exit;
          return [{ x: exit.position.x, z: exit.position.z, color: '#fde68a' }];
        }
        const gate = world?.markers?.['splat-gate'];
        if (!gate) return [];
        return [{ x: gate.position.x, z: gate.position.z, color: '#4ade80' }];
      },
      onHoldWorld: (x, z, meta = {}) => {
        if (!explorer) return;
        if (meta.phase === 'end') {
          explorer.endPointSteer?.(meta.pointerId);
          return;
        }
        if (meta.phase === 'start') {
          explorer.beginPointSteer?.(x, z, { pointerId: meta.pointerId, announce: true });
        } else {
          explorer.updatePointSteer?.(x, z);
        }
      }
    });

    // Optional Google Photorealistic 3D Tiles preview (API key required)
    tryCreateGoogleTilesLayer({
      scene,
      camera,
      renderer,
      key: resolveGoogleMapsKey()
    }).then((layer) => {
      googleTiles = layer;
      if (layer?.ok && layer?.message) toast(layer.message);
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

  try {
    await spawnPlayerModel();
  } finally {
    hideLoading();
  }
  paintProgressHud();
  resizeExplore();
  last = performance.now();
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(exploreFrame);
  paintTutorial();
  if (returning) restoreExploreSnapshot();
  if (!tutorialSkipped(progress) && tutorialStep(progress) === 'dummy') placeDummyAhead();
  if (els.waypointHud && !els.waypointHud.dataset.bound) {
    els.waypointHud.dataset.bound = '1';
    const faceFromPill = (e) => {
      if (e.button != null && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      explorer?.requestFaceGoal?.(currentDestination(), true);
    };
    els.waypointHud.addEventListener('pointerdown', faceFromPill, true);
    els.waypointHud.addEventListener('click', faceFromPill);
  }
  attachRealmGuide();
  faceActiveGoal();
  const zone = new URLSearchParams(location.search).get('zone');
  if (!returning && zone === 'forest') {
    await enterClearing(true);
  }
  const netMode = runtime?.config?.netMode || 'solo';
  if (!inClearing && tutorialSkipped(progress)) {
    toast(!progress.activeMissionId ? 'Realm cleared. Explore freely!' : netMode === 'solo' ? 'Follow the gold arrow.' : `Online mode: ${netMode}`);
  }
}

function resizeExplore() {
  if (!renderer || !camera) return;
  const w = els.scene.clientWidth || window.innerWidth;
  const h = els.scene.clientHeight || window.innerHeight;
  camera.aspect = w / Math.max(1, h);
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
}

function advanceMission(mission) {
  const nextProgress = finishMission(progress, mission);
  if (nextProgress === progress) return;
  const before = levelFromXp(progress.xp).level;
  progress = saveProgress(nextProgress);
  rewardFeedback(mission.xp, before);
  runtime?.bus.emit(RealmEvents.MISSION_COMPLETE, { missionId: mission.id, progress });
  const lvl = levelFromXp(progress.xp).level;
  faceActiveGoal();
  const next = getMission(progress.activeMissionId);
  toast(next
    ? `Mission complete! +${mission.xp} XP · Next: ${next.title}`
    : `Mission complete! +${mission.xp} XP · Level ${lvl}`);
}

function currentDestination() {
  const mission = getMission(progress.activeMissionId);
  if (!inClearing && !tutorialSkipped(progress)) {
    const step = tutorialStep(progress);
    if (step === 'walk') return { ...world.lessonRing, label: 'Golden ring' };
    if (step === 'dummy' && world.trainingDummy) {
      const {x,z} = world.trainingDummy.position;
      return {x,z,label:'Training dummy'};
    }
    return null;
  }
  let dest = resolveMissionDestination(mission, world);
  const gate = world?.markers?.['splat-gate'];
  if (inClearing && clearing?.world) {
    const open = mission?.kind === 'collect'
      ? clearing.world.relics.filter(item => !item.userData.taken) : [];
    let spot = null;
    let best = Infinity;
    const px = playerRoot?.position.x || 0;
    const pz = playerRoot?.position.z || 0;
    for (const relic of open) {
      const d = Math.hypot(relic.position.x - px, relic.position.z - pz);
      if (d < best) { best = d; spot = relic; }
    }
    if (!spot) spot = clearing.world.markers?.exit;
    if (spot) {
      dest = {
        x: spot.position.x,
        z: spot.position.z,
        label: open.length ? 'Clearing relic' : 'Exit ring'
      };
    }
  }
  if (!inClearing && mission?.kind === 'collect') {
    if (gate && !splatDisabled) return {x: gate.position.x, z: gate.position.z, label:'Forest gate'};
    const nearest = explorer.nearestRelic(world.relics, Infinity);
    if (nearest) return {x:nearest.position.x, z:nearest.position.z, label:'Forest relic'};
  }
  return dest;
}

function faceActiveGoal(forced) {
  const dest = forced || currentDestination();
  explorer?.requestFaceGoal?.(dest);
}

function showLoading(text, amount) {
  const loading = $('loading-overlay');
  const bar = $('loading-bar');
  const label = $('loading-label');
  if (loading) {
    loading.classList.remove('hidden');
    loading.hidden = false;
  }
  if (bar) bar.style.transform = `scaleX(${Math.max(0.04, Math.min(1, amount || 0.08))})`;
  if (label && text) label.textContent = text;
}

function hideLoading() {
  const loading = $('loading-overlay');
  if (!loading) return;
  loading.classList.add('hidden');
  loading.hidden = true;
}

async function enterClearing(force = false) {
  if (openingClearing || inClearing) return;
  if (!force && splatDisabled) {
    toast('Follow the arrow to relics in the painted forest.');
    return;
  }
  openingClearing = true;
  showLoading('Opening the forest clearing', 0.08);
  try {
    if (!clearing) {
      clearing = await createSplatZone({
        scene,
        renderer,
        onProgress: (amount, text) => showLoading(text, amount)
      });
      playerRoot.add(clearing.shadow);
    }
  } catch (err) {
    console.warn(err);
    hideLoading();
    splatDisabled = true;
    paintProgressHud();
    toast('Follow the arrow to relics in the painted forest.');
    return;
  } finally {
    openingClearing = false;
  }
  syncRelics(clearing.world);
  outsideClearing = {
    x: playerRoot.position.x,
    y: playerRoot.position.y,
    z: playerRoot.position.z,
    rotY: playerRoot.rotation.y,
    yaw: explorer.getYaw?.() ?? Math.PI,
    visibleMeshes: [],
    fog: scene.fog?.density
  };
  world.root.traverse((obj) => {
    if ((obj.isMesh || obj.isSprite) && obj.visible) {
      outsideClearing.visibleMeshes.push(obj);
      obj.visible = false;
    }
  });
  clearing.group.visible = true;
  clearing.shadow.visible = true;
  explorer.setWorld(clearing.world);
  const spawn = clearing.ground.spawn || { x: 0, z: -2 };
  const y = clearing.world.groundY(spawn.x, spawn.z);
  playerRoot.rotation.set(0, 0, 0);
  playerRoot.position.set(spawn.x, y, spawn.z);
  explorer.setYaw(-2.356);
  explorer.setViewMul?.(3.05, 1.7);
  if (scene.fog?.isFogExp2) scene.fog.density = 0.0035;
  explorer.setFogHold?.(0.0035);
  inClearing = true;
  paintProgressHud();
  clearingFrames = [];
  hideLoading();
  toast(progress.activeMissionId === 'forest_relics'
    ? 'Walk up to the relics, then return through the gold ring.'
    : 'Explore the clearing. The gold ring leads home.');
}

function leaveClearing() {
  if (!inClearing || !outsideClearing) return;
  inClearing = false;
  clearing.group.visible = false;
  clearing.shadow.visible = false;
  for (const mesh of outsideClearing.visibleMeshes) mesh.visible = true;
  if (world.trainingDummy) world.trainingDummy.visible = false;
  explorer.setWorld(world);
  const back = outsideClearing;
  playerRoot.rotation.set(0, back.rotY || 0, 0);
  playerRoot.position.set(back.x, back.y, back.z);
  if (camera) camera.up.set(0, 1, 0);
  explorer.setYaw?.(back.yaw);
  explorer.setViewMul?.(1, 0);
  explorer.setFogHold?.(null);
  if (scene.fog?.isFogExp2 && back.fog != null) scene.fog.density = back.fog;
  outsideClearing = null;
  syncRelics(world);
  paintProgressHud();
  faceActiveGoal();
  toast('Back in the painted realm.');
}

function relicId(item) {
  return item.userData.relicId || item.userData.id;
}

function syncRelics(place) {
  const ids = Array.isArray(progress.flags.relicIds) ? progress.flags.relicIds : [];
  for (const relic of place.relics || []) {
    relic.userData.taken = ids.includes(relicId(relic)) || progress.completedMissions.includes('forest_relics');
    relic.visible = !relic.userData.taken;
  }
}

function collectRelic(item) {
  const updated = pickRelic(progress, relicId(item));
  if (updated === progress) return;
  const mission = getMission(progress.activeMissionId);
  progress = updated;
  item.userData.taken = true;
  item.visible = false;
  burst(item.position.x, item.position.y, item.position.z, 0xfde68a);
  sfx.pickup();
  if (progress.relics >= mission.collectNeed) {
    advanceMission(mission);
    syncRelics(explorer.getWorld());
    if (inClearing) toast('All relics found! Return through the gold ring.');
  } else {
    progress = saveProgress(progress);
    paintProgressHud();
    toast(`Relic ${progress.relics} of ${mission.collectNeed}`);
  }
}

function tryInteract() {
  if (mode !== 'explore' || explorePaused || openingClearing) return;
  const mission = getMission(progress.activeMissionId);
  const place = explorer.getWorld();
  if (!inClearing && !tutorialSkipped(progress)) return;
  if (mission?.kind === 'collect') {
    const relic = inClearing ? null : explorer.nearestRelic(place.relics, 7);
    if (relic) return collectRelic(relic);
  }
  const hit = explorer.nearestMarker(place.markers, inClearing ? 3.8 : 12);
  if (!hit) {
    toast('Nothing to interact with nearby');
    return;
  }
  const id = hit.marker.userData.id;
  if (id === 'splat-gate') {
    enterClearing();
    return;
  }
  if (id === 'splat-exit') {
    leaveClearing();
    return;
  }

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
    if (canDuel(progress, bossId)) {
      beginBattle(bossId);
      return;
    }
    toast(bossMission
      ? `${bossMission.title} is later. Follow the gold arrow.`
      : 'That rival is not ready.');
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
  try {
  if (mode !== 'explore' || explorePaused || !explorer) return;
  resolution.sample(document.hidden ? 0 : now - last);
  if (resolution.ratio !== renderer.getPixelRatio()) renderer.setPixelRatio(resolution.ratio);
  const realDt = frameDelta(last, now);
  last = now;
  explorer.noteFrame?.(realDt * 1000);
  const freeze = Math.min(realDt, hitStopLeft);
  hitStopLeft = Math.max(0, hitStopLeft - freeze);
  const simBudget = realDt - freeze;
  if (freeze > 0) explorer.update(0);
  let input = simBudget > 0
    ? substepSimulation((step) => explorer.update(step), simBudget)
    : null;
  if (!input) input = explorer.update(0) || {};
  const dt = realDt;
  if (!inClearing) {
    world.update(now * 0.001, playerRoot.position);
    world.relaxTrees?.(camera.position, playerRoot.position);
  } else if (clearing) {
    clearing.shadow.position.set(0, 0.04, 0);
    for (const relic of clearing.world.relics) {
      if (relic.userData?.taken) continue;
      relic.rotation.y += dt * 1.4;
      const gem = relic.userData?.gem;
      if (gem) gem.position.y = 1.05 + Math.sin(now * 0.004 + (relic.userData.bob || 0)) * 0.14;
    }
    clearingFrames.push(realDt);
    if (clearingFrames.length > 120) clearingFrames.shift();
    const coarse = window.matchMedia?.('(pointer: coarse)').matches;
    if (coarse && clearingFrames.length >= 90) {
      const avg = clearingFrames.reduce((sum, n) => sum + n, 0) / clearingFrames.length;
      if (avg > 0.08) {
        splatDisabled = true;
        leaveClearing();
        toast('The clearing was too heavy for this device. The painted forest stays.');
      }
    }
  }
  for (let i = energyBolts.length - 1; i >= 0; i--) {
    const bolt = energyBolts[i];
    bolt.life -= dt;
    bolt.mesh.position.x += bolt.vx * dt;
    bolt.mesh.position.z += bolt.vz * dt;
    bolt.mesh.material.opacity = Math.max(0, bolt.life * 1.4);
    if (bolt.life <= 0) {
      scene.remove(bolt.mesh);
      bolt.mesh.geometry.dispose();
      energyBolts.splice(i, 1);
    }
  }
  world.markers?.guide?.userData?.guideAvatar?.animate?.(dt, { moving: false });
  googleTiles?.update?.();
  for (let i = sparkles.length - 1; i >= 0; i--) {
    const s = sparkles[i];
    s.life -= dt;
    s.vy -= 6 * dt;
    s.mesh.position.x += s.vx * dt;
    s.mesh.position.y += s.vy * dt;
    s.mesh.position.z += s.vz * dt;
    s.mesh.material.opacity = Math.max(0, s.life * 1.6);
    if (s.life <= 0) {
      scene.remove(s.mesh);
      s.mesh.geometry.dispose();
      sparkles.splice(i, 1);
    }
  }

  const flyBar = $('fly-bar');
  const flyFill = $('fly-fill');
  if (flyBar && flyFill) {
    const stamina = input.flyStamina ?? 1;
    flyBar.hidden = !(explorer.isFlying?.() || stamina < 0.98);
    flyFill.style.transform = `scaleX(${Math.max(0, Math.min(1, stamina))})`;
  }
  $('speed-lines')?.classList.toggle('on', !!input.sprinting);

  const flyHint = $('fly-hint');
  if (flyHint) {
    flyHint.hidden = !explorer.isFlying?.();
    if (!flyHint.hidden) flyHint.textContent = lessonUsesTouch()
      ? 'Steer with MOVE. Release JUMP to land.'
      : 'Release Space to land. A and D turn. Shift boosts.';
  }
  if (input.flyToggled) {
    toast(explorer.isFlying?.()
      ? (lessonUsesTouch() ? 'Steer with MOVE. Release JUMP to land.' : 'Flying. Release Space to come down. A and D turn.')
      : (input.flyEmpty ? 'Out of flight energy. It refills on the ground.' : 'Landed'));
  }
  if (input.zoomChanged) {
    toast(`Camera · ${input.zoomLabel || explorer.getZoom?.()?.label || 'view'}`);
  }
  if (input.steerStarted) {
    toast('Hold to walk · release to stop');
  }
  const flyTag = $('fly-tag');
  if (flyTag) flyTag.hidden = !explorer.isFlying?.();

  // Minimap + waypoint: player + mission destination
  const mission = getMission(progress.activeMissionId);
  if (
    mission?.kind === 'collect'
    && !progress.completedMissions.includes(mission.id)
    && progress.relics >= (mission.collectNeed || 3)
  ) {
    advanceMission(mission);
  }

  if (!inClearing && !tutorialSkipped(progress) && playerRoot) {
    const step = tutorialStep(progress);
    const px = playerRoot.position.x;
    const pz = playerRoot.position.z;
    if (step === 'walk' && world.lessonRing) {
      if (Math.hypot(px - world.lessonRing.x, pz - world.lessonRing.z) < 2.8) advanceTutorial();
    } else if (step === 'run' && input.sprinting) {
      advanceTutorial();
    } else if (step === 'jump' && (input.jumpPressed || playerRoot.userData.airborne)) {
      advanceTutorial();
    } else if (step === 'fly' && explorer.isFlying?.()) {
      flyLessonDist += Math.hypot(explorer.velocity?.x || 0, explorer.velocity?.z || 0) * dt;
      if (flyLessonDist > 10) advanceTutorial();
    } else if (!window.__realmHoldShot && step === 'dummy' && world.trainingDummy && !(world.trainingDummy.userData.hits > 0)) {
      // Keep it in front of the camera until the first hit. A one-shot place
      // during the fly step left it inside a building or behind the player.
      placeDummyAhead();
    } else if (step === 'dummy' && (world.trainingDummy?.userData.hits || 0) > 0) {
      advanceTutorial();
    }
  }
  paintTutorial();

  if (inClearing && clearing?.world?.relics && playerRoot) {
    const touch = explorer.nearestRelic(clearing.world.relics, 1.5);
    if (touch) collectRelic(touch);
    const exit = clearing.world.markers?.exit;
    const stillOpen = getMission(progress.activeMissionId)?.kind === 'collect';
    if (!stillOpen && exit) {
      const dx = exit.position.x - playerRoot.position.x;
      const dz = exit.position.z - playerRoot.position.z;
      if (Math.hypot(dx, dz) < 2.15) leaveClearing();
    }
  }

  // Auto-pickup relics when close (collect missions feel less fiddly)
  if (!inClearing && mission?.kind === 'collect' && world?.relics) {
    const autoRelic = explorer.nearestRelic(world.relics, 6);
    if (autoRelic) collectRelic(autoRelic);
  }

  const dest = currentDestination();
  if (explorer.consumeFaceGoal?.()) explorer.requestFaceGoal(dest);
  if (els.minimapDestLabel) {
    els.minimapDestLabel.textContent = dest?.label || (tutorialSkipped(progress) ? 'Free roam' : 'Training');
  }
  minimap?.update?.(dt);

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
    // Point at the goal in CAMERA / screen space — independent of avatar facing
    const camYaw = explorer.getYaw?.() ?? Math.PI;
    let rel = viewBearing(dx, dz, camYaw);
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    els.waypointHud.hidden = false;
    if (els.waypointArrow) {
      els.waypointArrow.style.transform = `rotate(${(rel * 180) / Math.PI}deg)`;
    }
    if (els.waypointName) els.waypointName.textContent = dest.label || 'Goal';
    if (els.waypointDist) {
      const dir =
        Math.abs(rel) < 0.4 ? 'ahead'
          : Math.abs(rel) > 2.6 ? 'behind'
            : rel > 0 ? 'right' : 'left';
      const bearing = `${Math.max(0, destDist).toFixed(0)} u · ${dir}`;
      const interact = lessonUsesTouch() ? 'tap E' : 'press E';
      if (!inClearing && (!tutorialSkipped(progress) || dest.label === 'Forest relic')) {
        els.waypointDist.textContent = bearing;
      } else if (inClearing && dest.label === 'Exit ring' && destDist <= 3.8) {
        els.waypointDist.textContent = `${bearing} · ${interact}`;
      } else if (inClearing && dest.label === 'Clearing relic' && destDist < 2.4) {
        els.waypointDist.textContent = `${bearing} · walk in`;
      } else if (!inClearing && destDist < 12) {
        els.waypointDist.textContent = mission?.kind === 'reach' ? 'Arrive · auto' : `Nearby · ${interact}`;
      } else {
        els.waypointDist.textContent = bearing;
      }
    }
    // Auto-complete reach missions when close enough
    if (
      !inClearing && tutorialSkipped(progress) && mission?.kind === 'reach'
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
  if (positionSaveAcc > 5 && tutorialSkipped(progress) && !inClearing) {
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

  const near = (inClearing || tutorialSkipped(progress)) &&
    explorer.nearestMarker(explorer.getWorld().markers, inClearing ? 3.8 : 12);
  if (near) {
    els.prompt.hidden = false;
    els.prompt.textContent = `E · ${near.marker?.userData?.label || 'Interact'}`;
  } else {
    els.prompt.hidden = true;
  }

  if (input.interactPressed) tryInteract();

  renderer.render(scene, camera);
  } catch (err) {
    console.error('Realm frame error', err);
  } finally {
    if (mode === 'explore' && !explorePaused && explorer) {
      raf = requestAnimationFrame(exploreFrame);
    }
  }
}

async function beginBattle(bossId) {
  clearLingeringFx();
  captureExploreSnapshot();
  mode = 'battle';
  explorePaused = false;
  const tutorialEl = $('tutorial');
  if (tutorialEl) tutorialEl.hidden = true;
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
    if (mission && mission.id === progress.activeMissionId) {
      advanceMission(mission);
      if (!progress.activeMissionId) {
        title.textContent = 'Realm cleared!';
        body.textContent = `All ${MISSIONS.length} missions complete · ${progress.wins} victories · ${progress.xp} XP. Explore freely or challenge a rival again.`;
      }
    } else if (boss) {
      grantXp(boss.xpReward || 0);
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
  list.replaceChildren();
  for (const m of MISSIONS) {
    const done = progress.completedMissions.includes(m.id);
    const active = progress.activeMissionId === m.id;
    const li = document.createElement('li');
    li.className = done ? 'done' : active ? 'active' : 'locked';
    li.innerHTML = `<strong>${m.title}</strong><span>${missionSummary(m)}</span>`;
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
    $('hair-color').value = colorToCssHex(draftAvatar.visual.hair);
    $('outfit-color').value = colorToCssHex(draftAvatar.visual.outfit);
    $('aura-color').value = colorToCssHex(draftAvatar.visual.aura);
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

function showBootError(message) {
  const panel = $('boot-error');
  const text = $('boot-error-text');
  if (text) text.textContent = message || 'The realm could not start.';
  showOverlay(null);
  if (panel) {
    panel.classList.remove('hidden');
    panel.hidden = false;
  }
  mode = 'boot';
}

function hideBootError() {
  const panel = $('boot-error');
  if (!panel) return;
  panel.classList.add('hidden');
  panel.hidden = true;
}

function wireUi() {
  $('play-now')?.addEventListener('click', async () => {
    unlockAudio();
    const btn = $('play-now');
    if (btn) btn.disabled = true;
    playWanted = true;
    hideBootError();
    try {
      const ok = await bootPromise;
      if (!ok) {
        showBootError(bootError?.message || 'The realm could not start.');
        return;
      }
      await startExploreOnce();
    } catch (err) {
      console.error(err);
      showBootError(err?.message || 'The realm could not start.');
    } finally {
      if (btn) btn.disabled = false;
    }
  });

  $('enter-avatar')?.addEventListener('click', () => {
    openAvatarOverlay({ fromExplore: false });
  });

  els.prompt?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!els.prompt.hidden) tryInteract();
  });

  $('tutorial-skip')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    progress = markTutorial(progress, 'done', true);
    progress = saveProgress(progress);
    paintTutorial();
    sfx.ui();
    faceActiveGoal();
    toast('Lesson skipped. Follow the gold arrow.');
  });

  $('reset-view')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    explorer?.resetView?.();
    toast('View reset. Camera and zoom are back to normal.');
  });

  window.addEventListener('keydown', (e) => {
    if (e.code === 'KeyM' && !e.ctrlKey && !e.metaKey && mode === 'explore' && !explorePaused) {
      openMissions(e);
    }
  });

  $('preview-avatar').addEventListener('click', async () => {
    const button = $('preview-avatar');
    button.disabled = true;
    try {
      const { previewAvatar } = await import('./realm-preview.js');
      button.disabled = false;
      if (!$('avatar-overlay').hidden && !$('avatar-overlay').classList.contains('hidden')) {
        button.focus();
        previewAvatar(buildPlayerDef(readDraftFromForm()));
      }
    } catch (error) {
      console.error(error);
      toast('Preview unavailable. Please try again.');
    } finally {
      button.disabled = false;
    }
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

  const openMissions = (e) => {
    if (e?.target?.closest?.('#tutorial, #tutorial-skip')) return;
    e?.preventDefault?.();
    e?.stopPropagation?.();
    paintMissionList();
    showOverlay('missionPanel');
    if (els.missionPanel) {
      els.missionPanel.classList.remove('hidden');
      els.missionPanel.hidden = false;
    }
    if (mode === 'explore') {
      explorePaused = true;
      const lesson = $('tutorial');
      if (lesson) lesson.hidden = true;
      cancelAnimationFrame(raf);
    }
  };
  const closeMissions = () => {
    explorePaused = false;
    if (mode === 'explore' || scene) {
      mode = 'explore';
      showOverlay(null);
      paintTutorial();
      last = performance.now();
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(exploreFrame);
    } else {
      showOverlay('welcome');
    }
  };
  for (const id of ['open-missions-welcome', 'open-missions-hud']) {
    const btn = $(id);
    if (!btn) continue;
    btn.addEventListener('click', openMissions);
    btn.addEventListener('pointerup', openMissions);
  }
  $('close-missions')?.addEventListener('click', closeMissions);

  $('resume-explore')?.addEventListener('click', async () => {
    showOverlay(null);
    await startExplore();
  });

  $('reset-progress')?.addEventListener('click', () => {
    if (!confirm('Reset Realm Quest progress?')) return;
    progress = resetProgress();
    paintProgressHud();
    paintWelcomeCard();
    toast('Progress reset');
    showOverlay('welcome');
  });

  $('open-avatar-ingame')?.addEventListener('click', () => {
    openAvatarOverlay({ fromExplore: true });
  });
}

async function boot() {
  if (!unlockBrowserZoom) unlockBrowserZoom = lockBrowserZoom();
  bootError = null;
  try {
    runtime = await createRealmRuntime();
    hydrateMissions(runtime.content.missions);
    progress = resumeCampaign(progress);
    splatDisabled = !prefersSplatZone();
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
    bootError = err;
    return false;
  }

  paintProgressHud();
  paintWelcomeCard();
  if (!playWanted && mode === 'boot' && els.avatar.classList.contains('hidden')) showOverlay('welcome');
  return true;
}

wireUi();
const bootParams = new URLSearchParams(location.search);
const shotMode = bootParams.get('shot');
const autoForest = bootParams.get('zone') === 'forest';
if (shotMode || autoForest) playWanted = true;
$('boot-retry')?.addEventListener('click', async () => {
  hideBootError();
  playWanted = true;
  bootPromise = boot();
  const ok = await bootPromise;
  if (!ok) {
    showBootError(bootError?.message || 'The realm could not start.');
    return;
  }
  try {
    await startExploreOnce();
  } catch (err) {
    console.error(err);
    showBootError(err?.message || 'The realm could not start.');
  }
});
if (shotMode || autoForest) {
  playWanted = true;
  showOverlay(null);
  const loading = $('loading-overlay');
  if (loading) {
    loading.classList.remove('hidden');
    loading.hidden = false;
  }
  const label = $('loading-label');
  if (label) label.textContent = autoForest ? 'Opening the forest clearing' : 'Opening the realm';
}
bootPromise = boot().then(async (ok) => {
  if (ok && (shotMode || autoForest)) {
    try { await startExploreOnce(); } catch (err) { console.error(err); }
  }
  return ok;
});
