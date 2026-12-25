import {playGesture,playReply,playNotes} from './realm-pet-play.js';
import {chimeStops,chimeStep,advanceChime} from './realm-chime.js';
import {dayNumber,record,takeReward,renderDaily} from './realm-daily.js';
import {companions} from './realm-pets.js?play119';
import {encounters} from './realm-events.js';
import {region} from './realm-soundscape.js';
import {atlas} from './realm-atlas.js';
import {collected,renderAwards} from './realm-awards.js';
import {salvage,renderCraft} from './realm-craft.js';
import {stops,discover,travelList} from './realm-travel.js?atlas111';
import {solveSeal} from './realm-vault.js?vault93';
// Realm Quest — open-world adventure with avatar creation + mission boss fights.
// Presentation layer on top of js/realm runtime (entities, chunks, net, content).
import {equipped,renderShop} from './realm-shop.js?awards104';
import {learned,renderSkills} from './realm-growth.js?paths105';
import * as THREE from './vendor/three/three.module.min.js';
import { resolutionBudget } from './realm-graphics.js?water64';
import {loadModel} from './realm-cast.js?faces104';

import { createRealmWorld, dominantBiome } from './realm-world.js?quay95';
import { createExplorer, frameDelta, substepSimulation, HIT_STOP_SEC, HIT_TEXT_MS } from './realm-explore.js?pets118';
import { runRealmBattle } from './realm-battle.js?pets118';
import { MISSIONS, getMission, resumeCampaign, finishMission, canDuel, pickRelic, hydrateMissions } from './realm-missions.js?quay95';
import {
  loadProgress, saveProgress, awardXp, levelFromXp, resetProgress,
  saveLastPosition
} from './realm-progress.js?phase1';
import {
  AVATAR_PRESETS, getAvatarPreset, buildPlayerDef, REALM_BOSSES, hydrateRoster
} from './realm-roster.js?quay95';
import { createRealmRuntime, RealmEvents } from './realm/runtime.js?cast2';
import { tryCreateGoogleTilesLayer, resolveGoogleMapsKey } from './realm-google-tiles.js';
import { createMinimap, resolveMissionDestination, viewBearing } from './realm-minimap.js';
import { lockBrowserZoom, resetLayoutScale } from './realm-browser-zoom.js?turn1';
import { setEffects, sfx, unlockAudio, soundscape, audioScore, mixLevel, audioGraph } from './realm-audio.js?pets118';
import {
  tutorialSkipped, tutorialStep, tutorialInfo, tutorialCopy, nextTutorialStep, markTutorial, exploreStart,
  placeTrainingDummyClear
} from './realm-tutorial.js?phase1';

const $ = (id) => document.getElementById(id);
const mobileView = matchMedia('(pointer: coarse), (max-width: 800px), (max-height: 520px)');
const optionsMenu = $('game-options');
const screenButton = $('game-screen');
function enterMobileScreen() {
  if (!mobileView.matches || !document.fullscreenEnabled || document.fullscreenElement) return;
  // Request during the initiating tap. Embedded browsers may decline.
  document.documentElement.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
function refreshScreenButton() {
  screenButton.hidden = !document.fullscreenEnabled;
  screenButton.textContent = document.fullscreenElement ? 'Leave fullscreen' : 'Fullscreen';
}
document.addEventListener('fullscreenchange', refreshScreenButton);
screenButton.onclick = () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else enterMobileScreen();
};
$('game-menu').onclick = () => {
  refreshScreenButton();
  optionsMenu.returnValue = '';
  optionsMenu.showModal();
};
optionsMenu.onclose = () => {
  if (optionsMenu.returnValue && optionsMenu.returnValue !== 'close' && !$('hud-actions').hidden)
    $(optionsMenu.returnValue)?.click();
};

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
setEffects(progress.flags);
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
let lastDailyStop=null;
let googleTiles = null;
let minimap = null;
let unlockBrowserZoom = null;
let explorePaused = false;
let findDojo = false;
let findJun = false;
let findPier = false;
let mapPin=null;
let chimeMarker, lastHint='', nextHint=0;
function chimeGoal() {
  if (!world || !progress.flags.chimeTracking || !tutorialSkipped(progress) || world.rooms.active ||
      mapPin || findJun || findPier || findDojo) return null;
  return chimeStops[chimeStep(progress.flags)];
}
function nearChime() {
  const stop=chimeGoal();
  if(!stop) return false;
  const p=playerRoot.position;
  return Math.hypot(p.x-stop.x,p.z-stop.z,p.y-world.groundY(stop.x,stop.z))<2.4;
}
function inspectChime() {
  const step=chimeStep(progress.flags);
  const stop=chimeStops[step];
  if(step===2) return beginBattle('city_echo',false,false,true);
  roadTalk(stop.label,'The Lost Chime · '+(step+1)+'/3',stop.line,'Follow the clue',()=>{
    advanceChime(progress.flags,step);
    progress=saveProgress(progress);
    faceActiveGoal();
    toast(chimeStops[step+1].clue);
  });
}
const voices={
  Pip:   {notes:[[560,340,.11],[720,230,.17]], hello:'Yip! Race you to the clouds!'},
  Lumi:  {notes:[[880,140,.13],[1175,-90,.22]], hello:'Boop! A moonbeam for you!'},
  Maple: {notes:[[430,165,.12],[510,-130,.2]], hello:'Can I nap on your shoulder?'},
  Mochi: {notes:[[390,380,.14],[770,-440,.31]], hello:'Mrrp! Chin scratches, please!'},
  Pebble:{notes:[[610,-180,.12],[610,-100,.12],[820,95,.14]], hello:'Waddle with me!'},
  Boba:  {notes:[[310,300,.1],[490,380,.1],[730,420,.14]], hello:'Bloop! I saved you a bubble!'}
};
const petPoint=new THREE.Vector3();
const chat=$('pet-chat');
let nearby='',talker,lastPetTap=-Infinity,streak=0;
function projectPet(pet) {
  pet.getWorldPosition(petPoint);
  petPoint.y+=.09;
  petPoint.project(camera);
  if(Math.abs(petPoint.z)>1 || Math.abs(petPoint.x)>1 || Math.abs(petPoint.y)>1) return false;
  petPoint.x=(1+petPoint.x)*renderer.domElement.clientWidth/2;
  petPoint.y=(1-petPoint.y)*renderer.domElement.clientHeight/2;
  return true;
}
let cancelPlay;
const playCounts=new Map();
function touchPet(event) {
  const pet=world.companions.active;
  if(!pet || explorePaused || mode!=='explore' || !projectPet(pet)) return false;
  const rect=renderer.domElement.getBoundingClientRect();
  const radius=Math.max(24,rect.height*.32*camera.projectionMatrix.elements[5]/(2*camera.position.distanceTo(pet.position)));
  if(Math.hypot(event.clientX-rect.left-petPoint.x,event.clientY-rect.top-petPoint.y)>radius) return false;
  if(!event.isPrimary || event.button!==0) return false;
  unlockAudio();
  cancelPlay=playGesture(event,action=>reactToPet(pet,action));
  return true;
}
function reactToPet(pet,action) {
  if(pet!==world.companions.active || explorePaused || mode!=='explore' || optionsMenu.open) return;
  const now=performance.now(), elapsed=now-lastPetTap;
  if(talker===pet && elapsed<340) return;
  streak=action!=='tap' ? -1 : talker===pet && elapsed<5500 ? (streak+1)%3 : 0;
  lastPetTap=now;
  talker=pet;
  const voice=voices[pet.name];
  const greeting=explorer.isFlying() ? 'Wheee! We’re flying!' :
    nearby ? 'Psst! I found '+nearby+'!' : voice.hello;
  let line=[greeting,'You came back!','You’re my favorite human!'][streak];
  if(action!=='tap') {
    const key=pet.name+action;
    const index=playCounts.get(key)||0;
    line=playReply(pet.name,action,index);
    playCounts.set(key,index+1);
  }
  chat.textContent=pet.name+' ♥ '+line;
  positionChat();
  sfx.chirp(playNotes(voice.notes,action));
  world.companions.cuddle(camera,action);
}
function positionChat() {
  if(!talker) return;
  const age=performance.now()-lastPetTap;
  if(age>5500 || talker!==world.companions.active) talker=null;
  chat.hidden=!talker || age>2600 || !projectPet(talker);
  if(chat.hidden) return;
  const margin=Math.min(108,renderer.domElement.clientWidth*.26);
  chat.style.left=THREE.MathUtils.clamp(petPoint.x,margin,renderer.domElement.clientWidth-margin)+'px';
  chat.style.top=Math.max(100,petPoint.y)+'px';
}
function updateTrail(now,dt) {
  const p=playerRoot.position, stop=chimeGoal();
  if(stop && !chimeMarker) {
    chimeMarker=new THREE.Mesh(new THREE.OctahedronGeometry(.26),
      new THREE.MeshStandardMaterial({color:0xffcf59,emissive:0xb85c0e,roughness:.28}));
    scene.add(chimeMarker);
  }
  if(chimeMarker) {
    chimeMarker.visible=!!stop;
    if(stop) chimeMarker.position.set(stop.x,world.groundY(stop.x,stop.z)+2.6,stop.z);
  }
  const flags=progress.flags;
  let interest=null;
  if(flags.pet && !flags.noPetHints && tutorialSkipped(progress) && !world.rooms.active) {
    const target=stop || (flags.echoJewel ? null : {x:world.cave.x,z:world.cave.z+3});
    if(target && Math.hypot(target.x-p.x,target.z-p.z)<9) interest=target;
    if(!interest && world.workshop && Math.hypot(p.x+9.5,p.z-16)<8) interest={x:-9.5,z:16,label:'Jun’s workshop'};
  }
  world.companions.update(flags.pet,p,explorer.getYaw(),dt,flags.petClose,interest);
  nearby=interest ? interest.label || 'the crystal chest' : '';
  if(!interest) { lastHint=''; return; }
  const label=interest.label || 'the crystal chest';
  if(now>nextHint && lastHint!==label && world.companions.active && !nearChime()) {
    lastHint=label;
    nextHint=now+12000;
    toast(flags.pet+' spotted '+label+' nearby');
  }
}
let practiceHits = null;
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

function countDaily(id) {
  if(record(progress,id)) progress=saveProgress(progress);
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
  const show = mode === 'explore' && !explorePaused && !tutorialSkipped(progress);
  banner.hidden = !show;
  if (world?.tutorialRing) {
    const walking = show && tutorialStep(progress) === 'walk';
    world.tutorialRing.visible = walking;
    world.ringPost.visible = walking;
  }
  els.missionTitle.hidden = els.missionSummary.hidden = show;
  if (!show) {
    if (tutorialSkipped(progress) && world?.trainingDummy) world.trainingDummy.visible = false;
    return;
  }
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
  if (mission.kind === 'collect') return 'Follow the arrow to each glowing relic.';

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
  if (mission?.kind === 'collect') {
    summary += ` (${progress.relics}/${mission.collectNeed})`;
  }
  els.missionSummary.textContent = summary;
  if(chimeGoal()) practiceHits=null;
}

document.addEventListener('visibilitychange',()=>{if(document.hidden) soundscape();});
function showOverlay(which) {
  if(which || mode!=='explore') soundscape();
  for (const key of ['welcome', 'avatar', 'missionPanel', 'result']) {
    const el = els[key];
    if (!el) continue;
    el.classList.toggle('hidden', key !== which);
  }
  const exploring = which == null && mode === 'explore';
  if (!exploring) { cancelPlay?.(); chat.hidden=true; talker=null; }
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

// Avatar wardrobe
function wardrobe() {
  const fields=['hair','outfit','aura'];
  const palette=$('palettes');
  palette.replaceChildren();
  for(const [name,...colors] of [
    ['Lagoon','#19204b','#117a91','#4bf5cc'],
    ['Ember','#6c192f','#d44625','#ffbd34'],
    ['Orchid','#432773','#9442af','#ff93cb'],
    ['Frost','#dbefff','#364983','#9ddfff'],
    ...(collected(progress)>=3?[['Aurora','#8ef9c3','#4e268f','#ff58c1']]:[])
  ]) {
    const btn=document.createElement('button');
    btn.type='button';
    const chips=document.createElement('i');
    chips.style.background='linear-gradient(90deg,'+colors[0]+' 33%,'+colors[1]+' 33% 66%,'+colors[2]+' 66%)';
    btn.append(chips,name);
    btn.onclick=()=>{
      fields.forEach((key,i)=>$(key+'-color').value=colors[i]);
      $('look-note').textContent=name+' colors selected. Preview to see the result.';
    };
    palette.append(btn);
  }
  const list=$('looks');
  list.replaceChildren();
  for(let i=1;i<=3;i++) {
    const key='look'+i, look=progress.flags[key];
    const row=document.createElement('div');
    row.className='look-slot';
    const recall=document.createElement('button'),store=document.createElement('button');
    recall.type=store.type='button';
    recall.disabled=!look;
    recall.textContent=i+' · '+(look?.name||'Empty');
    recall.onclick=()=>{
      selectPreset(look.presetId);
      $('avatar-name').value=look.name;
      for(const field of fields) $(field+'-color').value=colorToCssHex(look.visual[field]);
      $('look-note').textContent='Look '+i+' loaded. Save avatar to apply.';
    };
    store.textContent=look?'Replace':'Store';
    store.onclick=()=>{
      if(look && !confirm('Replace saved look '+i+'?')) return;
      const draft=readDraftFromForm();
      progress.flags[key]={name:draft.name,presetId:draft.presetId,visual:{...draft.visual}};
      progress=saveProgress(progress);
      wardrobe();
      $('look-note').textContent='Look '+i+' stored on this device.';
    };
    row.append(recall,store);
    list.append(row);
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

function smashCargo(hit) {
  const pos=world.cargo.hit(hit);
  if(!pos) return false;
  record(progress,'cargo');
  const reward=salvage(progress,pos.x < -20);
  progress=saveProgress(progress);
  toast(reward+' · Missions → Crafting');
  burst(pos.x,pos.y+.6,pos.z,0xffbf65);
  contactFlash(pos.x,pos.y+.6,pos.z);
  hitStopLeft=HIT_STOP_SEC;
  return true;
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
    get score(){return audioScore();},
    get camera() { return camera; },
    get renderer() { return renderer; },
    get scene() { return scene; },
    get hero() { return playerModel; },
    get playerRoot() { return playerRoot; },
    get world() { return world; },
    get explorer() { return explorer; },
    get hitStopLeft() { return hitStopLeft; },
    get audio() { return audioGraph(); }
  };
}

async function spawnPlayerModel() {
  const generation = ++heroGeneration;
  const def = buildPlayerDef(currentAvatar());
  def.gear=equipped(progress);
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
    world.companions=companions(world);
    world.encounters=encounters(world,$('event-status'),toast,amount=>{
      record(progress,'event');
      progress.flags.eventsWon=(progress.flags.eventsWon||0)+1;
      grantXp(amount);
      toast('Event complete · +'+amount+' XP');
    });
    world.weather.mode=progress.flags.weather || world.weather.mode;
    world.cycle.mode=progress.flags.dayMode || world.cycle.mode;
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
          const diving = id === 'kick' && !!(playerRoot?.userData?.airborne || explorer?.isFlying?.());
          sfx.swing(diving ? 'diving' : id);
          if (id === 'special') launchEnergyBlast();
        },
        onDawn: () => {
          dawnOn = !dawnOn;
          playerModel?.setPower?.(dawnOn);
          toast(dawnOn ? (lessonUsesTouch() ? 'Tap DAWN again to rest.' : 'Dawn Form. Press G again to rest.') : 'Dawn Form faded.');
        },
        onJump: () => {sfx.jump();countDaily('jump');},
        onLand: () => sfx.land(),
        onFlyStart: () => {sfx.fly();countDaily('fly');},
        onMelee: (hit) => {
          if(hit.id!=='special' && smashCargo(hit)) return;
          const dummy = world.practiceTarget(playerRoot.position);
          if (!dummy || !dummy.userData.hp) return;
          const dx = (dummy?.position.x || 0) - hit.x;
          const dz = (dummy?.position.z || 0) - hit.z;
          const dist = Math.hypot(dx, dz);
          if (dummy && dist < (hit.reach || 2.6) + 0.8) {
            const dealt = 1;
            dummy.userData.hits = (dummy.userData.hits || 0) + 1;
            dummy.userData.hp = Math.max(0, (dummy.userData.maxHp || 3) - (dummy.userData.hits));
            if (dummy === world.dojoDummy) {
              if (!dummy.userData.hp && progress.flags.targetTest === 'testing') {
                progress.flags.targetTest = 'ready';
                progress = saveProgress(progress);
                findPier=false;
                findJun = true;
                toast('Target tested! Return to Jun');
              }
              dummy.userData.hitAt = performance.now() / 1000;
            } else dummy.rotation.z = (Math.random() - 0.5) * 0.6;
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
            sfx.hit({ id: hit.id });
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
      leftBtn: $('turn-left'), rightBtn: $('turn-right'),
      zoomInBtn: $('zoom-in'),
      zoomOutBtn: $('zoom-out'),
      labelEl: $('zoom-label')
    });
    explorer.syncCameraToFacing?.();
    explorer.bindNavSurface?.(renderer.domElement, touchPet);
    if (!unlockBrowserZoom) unlockBrowserZoom = lockBrowserZoom();

    minimap = createMinimap(els.minimapCanvas, {
      worldSize: world.size || 800,
      viewRadius: 120,
      getPlayer: () => playerRoot
        ? { x: playerRoot.position.x, z: playerRoot.position.z }
        : null,
      getYaw: () => explorer?.getYaw?.() ?? Math.PI,
      getFacing: () => explorer?.getFacing?.() ?? playerRoot?.rotation.y ?? 0,
      getViewRadius: () => 120,
      getDestination: () => currentDestination(),
      getPins: () => getMission(progress.activeMissionId)?.kind === 'collect'
        ? world.relics.filter(r => !r.userData.taken).map(({position}) => ({
          x: position.x, z: position.z, color: '#c4b5fd'
        })) : [],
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
  const netMode = runtime?.config?.netMode || 'solo';
  if (tutorialSkipped(progress)) {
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
  // Resizing clears WebGL even when the conversation has paused the frame loop.
  if ($('guide-talk').open) renderer.render(scene, camera);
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

function currentDestination(ignorePin=false) {
  if(world?.rooms.vault && !progress.flags.quayLight) return progress.flags.quayGate?
    {x:0,z:-112,label:'Beacon'}:{x:-2,z:-102,label:'Blue seal'};
  if(world?.rooms.active) return {x:0,z:-95,label:'Exit'};
  const mission = getMission(progress.activeMissionId);
  if (!tutorialSkipped(progress)) {
    const step = tutorialStep(progress);
    if (step === 'walk') return { ...world.lessonRing, label: 'Golden ring' };
    if (step === 'dummy' && world.trainingDummy) {
      const {x,z} = world.trainingDummy.position;
      return {x,z,label:'Training dummy'};
    }
    return null;
  }
  if (world.dojoDummy && world.practiceTarget(playerRoot.position) === world.dojoDummy) {
    return {x:world.dojo.entry-1,z:world.dojo.z,label:'Dojo exit',practice:true};
  }
  if(mapPin && !ignorePin) return mapPin;
  const stop=chimeGoal();
  if(stop) return stop;
  if (findPier && world.pier) {
    if (playerRoot.position.z<48) return {x:-32,z:49,label:'Western dock'};
    return {x:-32+world.pier.keeper.position.x,z:60,label:'Lian · Lantern Pier'};
  }
  if (findJun && world.workshop) {
    const p = playerRoot.position;
    if (Math.abs(p.x)<3 && p.z<11) return {x:0,z:12,label:'Plaza arch'};
    if (p.x > -5.5 && p.z < 14) return {x:-6,z:12,label:'Workshop path'};
    return {x:-8,z:16,label:'Jun’s workshop'};
  }
  if (findDojo && world.dojo) {
    const {entry,z} = world.dojo;
    // Approach along the centre of the plaza to clear the arch and trees.
    const p = playerRoot.position;
    if (p.x < -5 && p.z > 13) return {x:-6,z:12,label:'Dojo approach'};
    if (p.z < z - 1 && Math.abs(p.x) < 3) return {x:0,z,label:'Dojo approach'};
    return {x:entry+.7,z,label:'Sun Court Dojo'};
  }
  if (mission?.kind==='story') return storyGoal(mission.id);
  if (mission?.kind === 'collect') {
    const nearest = explorer.nearestRelic(world.relics, Infinity);
    if (nearest) return {x:nearest.position.x, z:nearest.position.z, label:'Forest relic'};
  }
  return resolveMissionDestination(mission, world);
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

  } else {
    progress = saveProgress(progress);
    paintProgressHud();
    toast(`Relic ${progress.relics} of ${mission.collectNeed}`);
  }
}

function speak(dialog, onNext) {
  explorer.releaseHeldInputs();
  explorer.velocity.set(0, 0, 0);
  explorer.endPointSteer();
  explorePaused = true;
  els.prompt.hidden = true;
  cancelAnimationFrame(raf);
  dialog.returnValue = '';
  dialog.addEventListener('close', () => {
    if (dialog.returnValue === 'next') onNext();
    explorePaused = false;
    last = performance.now();
    raf = requestAnimationFrame(exploreFrame);
  }, {once:true});
  dialog.showModal();
}

function nearJun() {
  const p = playerRoot.position;
  return world.workshop && tutorialSkipped(progress) && p.x > -10 &&
    Math.hypot(p.x+9.5,p.z-16,p.y-world.workshop.position.y) < 4;
}

function nearLian() {
  if (!world.pier || !tutorialSkipped(progress)) return false;
  const p=playerRoot.position;
  const {keeper,root}=world.pier;
  return Math.hypot(p.x-root.position.x-keeper.position.x,p.y-root.position.y,p.z-root.position.z)<4;
}

function talkToLian() {
  const available=progress.flags.targetTest==='done';
  const done=progress.flags.pierDelivered;
  const deliver=available && !done;
  $('lian-line').textContent=done ? 'The lake students are practising on Jun’s targets. Thank you!'
    : deliver ? 'You brought the target Jun promised! Now the students can practise here while they wait for the ferry.'
    : 'Our practice target split in the rain. Can you help Jun test a replacement in the capital?';
  $('lian-talk').querySelector('[value=next]').textContent=done?'Goodbye':deliver?'Deliver · 30 XP':'Find Jun';
  speak($('lian-talk'),()=>{
    findPier=false;
    findJun=!available;
    findDojo=false;
    if (deliver && !progress.flags.pierDelivered) {
      progress.flags.pierDelivered=true;
      grantXp(30);
      toast('Delivery complete · +30 XP');
    }
    faceActiveGoal();
  });
}

function talkToJun() {
  findPier=false;
  const state = progress.flags.targetTest;
  const ready = state === 'ready';
  const done = state === 'done';
  $('jun-line').textContent = ready ? 'Three hits and the seams held! Here’s your reward for testing my target.'
    : done ? 'The new targets are ready for the students. Thanks for helping!'
    : state === 'testing' ? 'Try three punches or kicks on the dojo dummy, then come back and tell me how it held up.'
    : 'I stitched a new target for Sun Court Dojo. Can you land three hits on it and report back? I’ll pay 20 XP.';
  $('jun-talk').querySelector('[value=next]').textContent = ready ? 'Claim 20 XP' : done ? 'Got it' : state ? 'Find dojo' : 'Accept';
  speak($('jun-talk'), () => {
    findJun = false;
    findDojo = !ready && !done;
    if (ready && progress.flags.targetTest === 'ready') {
      progress.flags.targetTest = 'done';
      progress = awardXp(progress,20);
      paintProgressHud();
      toast('Target tested · +20 XP · Deliver to Lian via Missions');
    } else if (!state) {
      progress.flags.targetTest = 'testing';
      progress = saveProgress(progress);
    }
    faceActiveGoal();
  });
}

function roadTalk(name,role,line,action='Thanks',accept=()=>{}) {
  $('road-topic').hidden=true;
  $('road-name').textContent=name;
  $('road-role').textContent=role;
  $('road-line').textContent=line;
  $('road-talk').querySelector('[value=next]').textContent=action;
  speak($('road-talk'),accept);
}

function nearChest() {
  return tutorialSkipped(progress) && world.cave.near(playerRoot.position,world.hollow.y);
}
function storyGoal(id) {
  if(id==='quay_log' || id==='quay_duel') return {x:0,z:-80,label:id==='quay_log'?'Ferry log':'Gale Captain'};
  if(id==='quay_signal') return {x:0,z:-107.8,label:'Lighthouse'};
  if(id==='tide_signal') {
    const nori=world.crowd.walkers.find(w=>w.name==='Nori');
    const pos=nori.hero?.root.position || nori;
    return {x:pos.x,z:pos.z,label:'Nori'};
  }
  if(id==='tide_home') return {x:-32+world.pier.keeper.position.x,z:60,label:'Lian'};
  if(id==='tide_duel') return {...world.markers.mountain_shrine.position,label:'Tide Warden'};
  if (id==='bell_rumor') {
    const sora=world.crowd.walkers[0];
    const pos=sora.hero?.root.position || sora;
    return {x:pos.x,z:pos.z,label:'Sora'};
  }
  if (id==='bell_jewel') {
    const p=playerRoot.position;
    if (!world.cave.inside(p.x,p.z) && (p.z>39 || Math.abs(p.x-52)>4))
      return {x:52,z:35,label:'Echo Hollow entrance'};
    return {x:52,z:47,label:'Echo Jewel'};
  }
  if (id==='bell_keeper') return {x:-32+world.pier.keeper.position.x,z:60,label:'Lian'};
  const shrine=world.markers.mountain_shrine.position;
  return {x:shrine.x,z:shrine.z,label:'Shrine bell'};
}

function storyPrompt() {
  const id=progress.activeMissionId;
  const p=playerRoot.position;
  if(!world.rooms.active && Math.hypot(p.x,p.z+80,p.y-.66)<3.4) {
    if(id==='quay_log') return 'Read the ferry log';
    if(id==='quay_duel') return 'Duel the Gale Captain';
  }
  if(id==='quay_signal' && progress.flags.quayLight && world.rooms.near(p)?.door?.type==='vault') return 'Check the beacon';
  if(id==='tide_signal' && world.crowd.near?.name==='Nori') return 'Ask Nori about the echo';
  if(id==='tide_home' && nearLian()) return 'Give Lian the last note';
  if(id==='tide_duel' && playerRoot.position.distanceTo(world.markers.mountain_shrine.position)<5) return 'Duel the Tide Warden';
  if (id==='bell_rumor' && world.crowd.near?.name==='Sora') return 'Talk to Sora';
  if (id==='bell_jewel' && nearChest()) return 'Read the carving';
  if (id==='bell_keeper' && nearLian()) return 'Ask about the bell';
  if (id==='bell_ring' && playerRoot.position.distanceTo(world.markers.mountain_shrine.position)<5) return 'Ring the bell';
  return '';
}

function playChapter() {
  const mission=getMission(progress.activeMissionId);
  const finish=()=>{
    findDojo=findJun=findPier=false;
    advanceMission(mission);
  };
  switch (mission.id) {
    case 'quay_log':
      return roadTalk('Ferry log',mission.title,'The Gale Captain has trapped our boats beyond the reef. Send the all-clear from the striped lighthouse. The keeper left clues in the blue houses.','Find the tower',finish);
    case 'quay_signal':
      return roadTalk('Lighthouse',mission.title,'Three sails turn toward shore. A crimson flag cuts across their path. The Gale Captain is waiting on the ferry landing!','Defend the fleet',finish);
    case 'quay_duel':
      return beginBattle('gale_captain');
    case 'tide_signal':
      return roadTalk('Nori',mission.title,'I heard your bell. Then the lake rang back! The Tide Warden has taken the last note to the shrine. Guard her rush when the current turns.','Climb to the shrine',finish);
    case 'tide_duel':
      return beginBattle('tide_warden');
    case 'tide_home':
      return roadTalk('Lian',mission.title,'There it is. The note that carries across the water. Look, the ferry lights are coming through the mist!','Sound the bell',()=>{
        sfx.bell();
        finish();
      });
    case 'bell_rumor':
      return roadTalk('Sora',mission.title,'The mountain bell fell silent after your duel. Without it, the ferry loses its way in fog. Look for a carving inside Echo Hollow.','Investigate',finish);
    case 'bell_jewel':
      return roadTalk('Echo Hollow',mission.title,
        (progress.flags.echoJewel?'Your jewel fits the carving. ':'You lift the jewel from the chest. ')+
        'An inscription appears. “Ask the keeper where the water sings.”','Find Lian',()=>{
          claimJewel();
          finish();
        });
    case 'bell_keeper':
      return roadTalk('Lian',mission.title,'Listen to the waves. Two short notes and a long one. The jewel remembers them now. Take it to the mountain shrine.','To the shrine',finish);
    case 'bell_ring':
      return roadTalk('Mountain shrine',mission.title,'The jewel glows in your hand. Play Lian’s three notes to guide the ferry home.','Ring bell',()=>{
        sfx.bell();
        world.markers.mountain_shrine.userData.rung=performance.now()/1000;
        const p=playerRoot.position;
        burst(p.x,p.y+1.4,p.z,0x7ffff3);
        finish();
        toast('The ferry is home · Chapter complete · +60 XP');
      });
  }
}

function claimJewel() {
  if (progress.flags.echoJewel) return;
  progress.flags.echoJewel=true;
  if (!progress.inventory.includes('echo-jewel')) progress.inventory.push('echo-jewel');
  grantXp(25);
}

function roomAction(action) {
  const rooms=world.rooms;
  if(action.door) {
    rooms.unlock(progress.flags.quayGate);
    rooms.set(action.door);
    explorer.travel(0,-97);
    toast(rooms.vault?'Tide Vault · Seek the blue crystal':action.door.name+' · Counter ahead, exit behind');
  } else if(action.exit) {
    const door=rooms.active;
    rooms.set(null);
    explorer.travel(door.x,door.z,Math.sign(door.x)*Math.PI/2);
  } else if(action.seal) {
    if(progress.flags.quayLight) return toast('The beacon shines again');
    speak(solveSeal(action.seal===2),()=>{
      if(action.seal===1) {
        progress.flags.quayGate=true;
        rooms.unlock(true);
        toast('Gate open · Seek the gold crystal');
      } else {
        progress.flags.quayLight=true;
        grantXp(40);
        toast('Beacon restored · +40 XP');
      }
      progress=saveProgress(progress);
      sfx.bell();
    });
  } else if(rooms.active.type==='shop') {
    $('open-missions-hud').click();
    const panel=$('shop').parentElement;
    panel.open=true;
    panel.scrollIntoView({block:'start'});
  } else {
    roadTalk(rooms.active.name,'Journal',rooms.active.z===-94?
      'At first light the keeper follows the tide marks to the striped tower. Look below the lantern.' :
      'I carved three signs into the tower stones. The sun rises, the wave crests, the moon follows.');
  }
}

function tryInteract() {
  if (mode === 'explore' && !explorePaused && nearChime()) return inspectChime();
  if (mode === 'explore' && !explorePaused && nearJun()) return talkToJun();
  if (mode !== 'explore' || explorePaused) return;
  if(!world.rooms.active && storyPrompt()) return playChapter();
  const room=world.rooms.near(playerRoot.position);
  if(room) return roomAction(room);
  if(world.rooms.active) return;
  if (nearChest()) {
    if (progress.flags.echoJewel) return toast('You already found the Echo Jewel');
    return roadTalk('Echo Jewel','Echo Hollow','A blue jewel hums under the lid. A mountain shrine is etched into its face.','Take · 25 XP',()=>{
      claimJewel();
      toast('Echo Jewel collected · +25 XP');
    });
  }
  if (nearLian()) return talkToLian();
  const traveller=world.crowd.near;
  if (tutorialSkipped(progress) && traveller) {
    if(traveller.bossId) return beginBattle(traveller.bossId,false,true);
    roadTalk(traveller.name,traveller.activity,traveller.line);
    const topic=$('road-topic');
    topic.hidden=false;
    topic.textContent=traveller.question;
    topic.onclick=()=>{
      $('road-line').textContent=traveller.answer;
      topic.hidden=true;
      $('road-talk').querySelector('[value=next]').focus();
    };
    return;
  }
  if (world.dojoDummy && world.practiceTarget(playerRoot.position) === world.dojoDummy) {
    if (tutorialSkipped(progress)) beginBattle('city_echo', true);
    return;
  }
  const mission = getMission(progress.activeMissionId);
  const place = explorer.getWorld();
  if (!tutorialSkipped(progress)) return;
  if (mission?.kind === 'collect') {
    const relic = explorer.nearestRelic(place.relics, 7);
    if (relic) return collectRelic(relic);
  }
  const hit = explorer.nearestMarker(place.markers, 12);
  if (!hit) {
    toast('Nothing to interact with nearby');
    return;
  }
  const id = hit.marker.userData.id;
  if (mission?.kind === 'talk' && mission.targetId === id) {
    speak($('guide-talk'), () => advanceMission(mission));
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
  let input = simBudget > 0
    ? substepSimulation(explorer.update, simBudget)
    : null;
  if (!input) input = explorer.update(0) || {};
  const dt = realDt;
  world.hollow.opened=!!progress.flags.echoJewel;
  world.update(now * 0.001, playerRoot.position);
  updateTrail(now,dt);
  world.encounters.update(dt,playerRoot.position,!tutorialSkipped(progress) || progress.flags.noEvents);
  world.cargo.update(dt);
  world.relaxTrees(camera.position, playerRoot.position);
  for (let i = energyBolts.length - 1; i >= 0; i--) {
    const bolt = energyBolts[i];
    const {x,y,z}=bolt.mesh.position;
    const travel=16*Math.min(dt,bolt.life);
    if(smashCargo({x,y:y-1.25,z,travel,yaw:Math.atan2(bolt.vx,bolt.vz)})) bolt.life=0;
    bolt.life -= dt;
    bolt.mesh.position.x += bolt.vx * dt;
    bolt.mesh.position.z += bolt.vz * dt;

    bolt.mesh.material.opacity = Math.max(0, bolt.life * 1.4);
    if (bolt.life <= 0) {
      scene.remove(bolt.mesh);
      bolt.mesh.geometry.dispose();
      bolt.mesh.material.dispose();
      energyBolts.splice(i, 1);
    }
  }
  world.workshop?.userData.vendor?.animate(dt, { moving: false });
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

  if (!tutorialSkipped(progress) && playerRoot) {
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
      flyLessonDist += Math.hypot(explorer.velocity?.x || 0, explorer.velocity?.z || 0) * simBudget;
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

  // Auto-pickup relics when close (collect missions feel less fiddly)
  if (mission?.kind === 'collect' && world?.relics) {
    const autoRelic = explorer.nearestRelic(world.relics, 6);
    if (autoRelic) collectRelic(autoRelic);
  }

  if (findDojo && world.practiceTarget(playerRoot.position) === world.dojoDummy) {
    findDojo = false;
  }
  if(mapPin && Math.hypot(playerRoot.position.x-mapPin.x,playerRoot.position.z-mapPin.z)<3) {
    toast('Reached '+mapPin.name);
    mapPin=null;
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
      if (chimeGoal() || mapPin || findPier || findJun || findDojo || dest.practice || !tutorialSkipped(progress) || dest.label === 'Forest relic') {
        els.waypointDist.textContent = bearing;
      } else if (mission?.kind==='story' && !storyPrompt()) {
        els.waypointDist.textContent=bearing;
      } else if (destDist < 12) {
        els.waypointDist.textContent = mission?.kind === 'reach' ? 'Arrive · auto' : `Nearby · ${interact}`;
      } else {
        els.waypointDist.textContent = bearing;
      }
    }
    // Auto-complete reach missions when close enough
    if (
      !chimeGoal() && !mapPin && !world.rooms.active && !findPier && !findJun && !findDojo && !dest.practice && tutorialSkipped(progress) && mission?.kind === 'reach'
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

  if(!world.rooms.active && tutorialSkipped(progress) && !explorer.isFlying()) {
    const {x,z}=playerRoot.position;
    const visit=Math.hypot(x,z+99)<21?'quay':Math.hypot(x+32,z-53)<11?'pier':null;
    if(visit && visit!==lastDailyStop) countDaily(visit);
    lastDailyStop=visit;
    const stop=discover(progress,playerRoot.position);
    if(stop) {
      progress=saveProgress(progress);
      toast('Fast travel unlocked · '+stop.name);
    }
  }
  positionSaveAcc += dt;
  if (positionSaveAcc > 5 && tutorialSkipped(progress)) {
    positionSaveAcc = 0;
    progress = saveLastPosition(progress, world.rooms.active ? {
      x:world.rooms.active.x,z:world.rooms.active.z,y:.66,yaw:0
    } : {
      x: playerRoot.position.x,
      y: playerRoot.position.y,
      z: playerRoot.position.z,
      yaw: playerRoot.rotation.y
    });
  }

  const biome = dominantBiome(playerRoot.position.x, playerRoot.position.z);
  if(mixLevel(progress.flags,'music') || mixLevel(progress.flags,'ambience'))
    soundscape(region(world,playerRoot.position,biome),world.weather.amount,progress.flags);
  const inDojo = dest?.practice;
  const trail=chimeGoal();
  const hits = trail ? trail.label : inDojo ? world.dojoDummy.userData.hits : findPier ? 'pier' : findJun ? 'jun' : findDojo ? 'dojo' : null;
  if (hits !== practiceHits) {
    practiceHits = hits;
    if (trail) {
      els.missionTitle.textContent='The Lost Chime · '+(chimeStep(progress.flags)+1)+'/3';
      els.missionSummary.textContent=trail.clue;
    } else if (inDojo) {
      els.missionTitle.textContent = 'Sun Court Dojo';
      els.missionSummary.textContent = hits === 3 ? 'Round complete!' : `Land 3 hits · ${hits}/3`;
    } else if (findPier) {
      els.missionTitle.textContent='Lantern Pier';
      els.missionSummary.textContent=progress.flags.targetTest==='done' && !progress.flags.pierDelivered ? 'Deliver Jun’s target to Lian' : 'Meet the pier keeper';
    } else if (findJun || findDojo) {
      els.missionTitle.textContent = findJun ? 'Jun’s workshop' : 'Sun Court Dojo';
      els.missionSummary.textContent = findJun
        ? progress.flags.targetTest === 'ready' ? 'Report back for 20 XP' : 'Talk to the target maker'
        : progress.flags.targetTest === 'testing' ? 'Test Jun’s target · 3 hits' : 'Practice at the dummy';
    } else paintProgressHud();
  }
  els.biomeTag.textContent = world.rooms.active?.name || (inDojo ? 'DOJO' : biome.toUpperCase());
  const alt = Math.max(0, playerRoot.position.y - world.sampleHeight(playerRoot.position.x, playerRoot.position.z));
  if (explorer.isFlying?.() && alt > 2) {
    els.biomeTag.title = `Altitude ${alt.toFixed(0)} u`;
  } else {
    els.biomeTag.title = '';
  }

  const near = tutorialSkipped(progress) &&
    explorer.nearestMarker(explorer.getWorld().markers, 12);
  const room=world.rooms.near(playerRoot.position);
  if(nearChime()) {
    els.prompt.hidden=false;
    els.prompt.textContent='E · '+trail.action;
  } else if((room && !storyPrompt()) || world.rooms.active) {
    els.prompt.hidden=!room;
    els.prompt.textContent=room?'E · '+room.label:'';
  } else if (inDojo && tutorialSkipped(progress)) {
    els.prompt.hidden = false;
    const distance = playerRoot.position.distanceTo(world.dojoDummy.position);
    els.prompt.textContent = hits === 3 ? 'Nice work! Resetting…' : distance > 3.4
      ? 'Move closer to the dummy' : lessonUsesTouch() ? 'PUNCH or KICK' : 'J punch · K kick';
    els.prompt.textContent += ' · E spar';
  } else if (storyPrompt()) {
    els.prompt.hidden=false;
    els.prompt.textContent='E · '+storyPrompt();
  } else if (nearChest()) {
    els.prompt.hidden=false;
    els.prompt.textContent=progress.flags.echoJewel?'Echo Hollow · Chest opened':'E · Open crystal chest';
  } else if (nearLian()) {
    els.prompt.hidden=false;
    els.prompt.textContent='E · Talk to Lian';
  } else if (nearJun()) {
    els.prompt.hidden = false;
    els.prompt.textContent = 'E · Talk to Jun';
  } else if (tutorialSkipped(progress) && world.crowd.near) {
    els.prompt.hidden=false;
    const rival=world.crowd.near;
    els.prompt.textContent=rival.bossId?'E · Duel '+rival.name:'E · Talk to '+rival.name;
  } else if (near) {
    els.prompt.hidden = false;
    els.prompt.textContent = `E · ${near.marker?.userData?.label || 'Interact'}`;
  } else {
    els.prompt.hidden = true;
  }

  if (input.interactPressed) tryInteract();

  world.updateVisibility(camera,renderer);
  renderer.render(scene, camera);
  positionChat();
  } catch (err) {
    console.error('Realm frame error', err);
  } finally {
    if (mode === 'explore' && !explorePaused && explorer) {
      raf = requestAnimationFrame(exploreFrame);
    }
  }
}

async function beginBattle(bossId, spar = false, roaming = false, chime = false) {
  if (mode !== 'explore') return;
  explorer.releaseHeldInputs();
  const rank = progress.flags.drillRank || 0;
  clearLingeringFx();
  captureExploreSnapshot();
  mode = 'battle';
  explorePaused = false;
  const tutorialEl = $('tutorial');
  if (tutorialEl) tutorialEl.hidden = true;
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  runtime?.bus.emit(RealmEvents.BATTLE_START, { bossId });
  if (!spar) runtime?.net.sendIntent({ type: 'battle', bossId, op: 'challenge' });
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
      gear: equipped(progress),
      skills: learned(progress),
      drillRank: spar ? rank : null,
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

  if(outcome.result==='win') countDaily('duel');
  mode = 'result';
  runtime?.bus.emit(RealmEvents.BATTLE_END, outcome);
  runtime?.bus.emit(RealmEvents.MODE, { mode });
  els.battleScene.hidden = true;
  const title = $('result-title');
  const body = $('result-body');
  if (chime) {
    const reward=advanceChime(progress.flags,2,outcome.result==='win');
    if(reward) {
      grantXp(reward);
      progress=saveProgress(progress);
    }
    title.textContent=reward?'The Lost Chime · Complete':'The guardian waits';
    body.textContent=reward?'The bell rings across Sun Court. The guardian bows. +40 XP':'Return to the dojo gate to retry. Both clues are saved.';
  } else if (roaming) {
    const key='rival_'+bossId;
    const won=outcome.result==='win';
    title.textContent=won?'Rival defeated':'Rival encounter';
    body.textContent=won?'Rematch won!':'Return to the avenue to challenge this rival again.';
    if(won && !progress.flags[key]) {
      progress.flags[key]=true;
      grantXp(20);
      progress=saveProgress(progress);
      body.textContent='First victory over '+outcome.foeName+' · +20 XP';
    }
  } else if (spar) {
    const won = outcome.result === 'win';
    title.textContent = won ? 'Drill complete' : 'Practice ended';
    body.textContent = won ? 'Great timing! Keep practising anytime.' : 'Return to the dojo and press E to practise again.';
    if (won && rank < 3) {
      progress.flags.drillRank = rank+1;
      grantXp(15);
      body.textContent = rank===2 ? 'All three drills mastered · +15 XP' : 'Next drill unlocked · +15 XP';
    }
  } else if (outcome.result === 'win') {
    title.textContent = 'Victory';
    body.textContent = `You defeated ${outcome.foeName}. The realm grows stronger with you.`;
    if(bossId==='tide_warden') body.textContent='The Warden returns the last note. Carry it to Lian at Lantern Pier.';
    const boss = REALM_BOSSES.find((b) => b.id === bossId);
    const mission = MISSIONS.find((m) => m.bossId === bossId);
    progress.wins += 1;
    if (mission && mission.id === progress.activeMissionId) {
      advanceMission(mission);
      if (!progress.activeMissionId) {
        title.textContent = bossId==='gale_captain'?'The fleet is home!':'Realm cleared!';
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

function paintDaily() {
  renderDaily($('daily-list'),progress,(id,day)=>{
    const reward=takeReward(progress,id,day);
    if(reward) grantXp(reward);
    paintMissionList();
  });
}
function paintMissionList() {
  paintDaily();
  const pet=$("companion");
  const step=chimeStep(progress.flags);
  const ready=mode==='explore' && world && tutorialSkipped(progress) && !world.rooms.active;
  $('chime-clue').textContent=step===3?'Completed · 40 XP earned':!ready?'Finish the lesson and step outside to begin.':
    (step+1)+'/3 · '+chimeStops[step].clue+' Earn 40 XP for completing the quest.';
  $('chime-track').hidden=!ready || step===3;
  $('chime-track').textContent=ready && chimeGoal()?'Return to campaign':step?'Resume quest':'Track quest';
  const distance=$('pet-distance'), hints=$('pet-hints');
  distance.value=progress.flags.petClose?'close':'normal';
  hints.checked=!progress.flags.noPetHints;
  distance.onchange=hints.onchange=()=>{
    progress.flags.petClose=distance.value==='close';
    progress.flags.noPetHints=!hints.checked;
    progress=saveProgress(progress);
  };
  pet.value=progress.flags.pet||"";
  pet.onchange=()=>{
    progress.flags.pet=pet.value;
    progress=saveProgress(progress);
  };
  const commit = () => {
    playerModel?.wear(equipped(progress));
    progress=saveProgress(progress);
    paintMissionList();
  };
  for(const key of ['music','ambience','effects']) {
    const slider=$('realm-'+key);
    slider.value=mixLevel(progress.flags,key);
    slider.nextElementSibling.value=slider.value+'%';
    slider.oninput=()=>slider.nextElementSibling.value=slider.value+'%';
    slider.onchange=()=>{
      unlockAudio();
      progress.flags[key]=Number(slider.value);
      if(key==='effects') setEffects(progress.flags);
      progress=saveProgress(progress);
    };
  }
  const weather=$('realm-weather');
  weather.value=progress.flags.weather || (matchMedia('(prefers-reduced-motion: reduce)').matches?'clear':'auto');
  weather.onchange=()=>{
    progress.flags.weather=weather.value;
    if(world) world.weather.mode=weather.value;
    progress=saveProgress(progress);
  };
  const time=$('realm-time');
  time.value=progress.flags.dayMode || (matchMedia('(prefers-reduced-motion: reduce)').matches?'day':'auto');
  time.onchange=()=>{
    progress.flags.dayMode=time.value;
    if(world) world.cycle.mode=time.value;
    progress=saveProgress(progress);
  };
  renderAwards($('awards'),progress,commit);
  renderCraft($('craft'),progress,commit);
  renderSkills($('skills'),progress,commit);
  renderShop($('shop'),progress,commit);
  if (progress.flags.echoJewel) $('shop').append('Treasure · Echo Jewel');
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
  wardrobe();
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
  const unlockOnGesture = () => unlockAudio();
  window.addEventListener('pointerdown', unlockOnGesture, { once: true });
  window.addEventListener('keydown', unlockOnGesture, { once: true });
  // Keep Space, E and movement keys inside the native dialog while it has focus.
  for (const event of ['keydown','keyup']) {
    for (const dialog of [$('guide-talk'), $('jun-talk'), $('lian-talk'), $('road-talk')]) dialog.addEventListener(event, e => { if (e.currentTarget.open) e.stopPropagation(); });
  }
  $('play-now')?.addEventListener('click', async () => {
    unlockAudio();
    enterMobileScreen();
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
    resetLayoutScale({force:true});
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
      const { previewAvatar } = await import('./realm-preview.js?craft103');
      button.disabled = false;
      if (!$('avatar-overlay').hidden && !$('avatar-overlay').classList.contains('hidden')) {
        button.focus();
        previewAvatar({...buildPlayerDef(readDraftFromForm()),gear:equipped(progress)});
      }
    } catch (error) {
      console.error(error);
      toast('Preview unavailable. Please try again.');
    } finally {
      button.disabled = false;
    }
  });

  $('save-avatar')?.addEventListener('click', async () => {
    if (!scene) enterMobileScreen();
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

  // Refresh an open panel across midnight. A stale button cannot claim yesterday's XP.
  setInterval(()=>{
    if(!els.missionPanel.classList.contains('hidden') && progress.flags.daily?.day!==dayNumber()) paintDaily();
  },10000);
  const openMissions = (e) => {
    if (e?.target?.closest?.('#tutorial, #tutorial-skip')) return;
    e?.preventDefault?.();
    e?.stopPropagation?.();
    paintMissionList();
    const route = $('find-dojo');
    route.hidden = !(mode === 'explore' && world?.dojo && tutorialSkipped(progress) && world.practiceTarget(playerRoot.position) !== world.dojoDummy);
    const pier = $('pier-route');
    $('open-atlas').hidden=route.hidden;
    const events=$('events-enabled'), start=$('start-event');
    events.checked=!progress.flags.noEvents;
    start.hidden=route.hidden || !events.checked;
    if(!route.hidden) world.encounters.menu(start,playerRoot.position);
    events.onchange=()=>{
      progress.flags.noEvents=!events.checked;
      progress=saveProgress(progress);
      start.hidden=route.hidden || !events.checked;
    };
    start.onclick=()=>{
      world.encounters.toggle(playerRoot.position);
      closeMissions();
    };
    const panel=$('travel-panel');
    panel.hidden=route.hidden;
    if(!panel.hidden) travelList(panel,progress,playerRoot.position,travelTo);
    $('ferry').hidden=route.hidden;
    $('ferry').textContent=playerRoot?.position.z < -65?'Ferry to Lantern Pier':'Ferry to Coral Quay';
    pier.hidden=route.hidden || !world?.pier;
    pier.textContent=findPier ? 'Track mission' : progress.flags.targetTest==='done' && !progress.flags.pierDelivered ? 'Lantern Pier · Deliver Jun’s target' : 'Visit Lantern Pier';
    const jun = $('find-jun');
    jun.hidden = route.hidden || !world?.workshop;
    jun.textContent = findJun ? 'Track mission' : progress.flags.targetTest === 'ready' ? 'Return to Jun · 20 XP' : 'Jun’s workshop';
    route.textContent = findDojo ? 'Track mission' : 'Find dojo';
    showOverlay('missionPanel');
    if (els.missionPanel) {
      els.missionPanel.classList.remove('hidden');
      els.missionPanel.hidden = false;
    }
    if (mode === 'explore') {
      explorer.releaseHeldInputs();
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
  function showMap() {
    if(mode!=='explore' || !tutorialSkipped(progress)) return;
    atlas(progress,playerRoot.position,currentDestination(true),mapPin,pin=>{
      mapPin=pin;
      findJun=findPier=findDojo=false;
      closeMissions();
      faceActiveGoal();
    },travelTo);
  }
  $('open-atlas').onclick=showMap;
  window.addEventListener('keydown',e=>{
    if(e.code!=='KeyN' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || mode!=='explore' ||
      explorePaused || !tutorialSkipped(progress)) return;
    openMissions(e);
    if(!$('open-atlas').hidden) {
      $('atlas').addEventListener('close',()=>{if(explorePaused) closeMissions();},{once:true});
      showMap();
    }
  });
  function travelTo(stop) {
    mapPin=null;
    if(mode!=='explore') return;
    findJun=findPier=findDojo=false;
    world.rooms.set(null);
    explorer.travel(stop.x,stop.z,stop.angle??Math.PI);
    const arrived=discover(progress,playerRoot.position);
    progress=saveLastPosition(progress,{...playerRoot.position,yaw:playerRoot.rotation.y});
    $('travel-panel').open=false;
    closeMissions();
    toast(stop.name+(arrived?' · Fast travel unlocked':''));
  }
  $('ferry').onclick=()=>travelTo(stops.find(s=>s.id===(playerRoot.position.z < -65?'pier':'quay')));
  $('chime-track').onclick=()=>{
    progress.flags.chimeTracking=!chimeGoal();
    mapPin=null;
    findJun=findDojo=findPier=false;
    progress=saveProgress(progress);
    closeMissions();
    faceActiveGoal();
  };
  $('pier-route').addEventListener('click', () => {
    mapPin=null;
    findJun=findDojo=false;
    findPier=!findPier;
    closeMissions();
    faceActiveGoal();
  });
  $('find-jun').addEventListener('click', () => {
    mapPin=null;
    findPier=false;
    findDojo = false;
    findJun = !findJun;
    closeMissions();
    faceActiveGoal();
  });
  $('find-dojo').addEventListener('click', () => {
    mapPin=null;
    findJun = false;
    findPier=false;
    findDojo = !findDojo;
    closeMissions();
    faceActiveGoal();
  });
  $('close-missions')?.addEventListener('click', closeMissions);

  $('resume-explore')?.addEventListener('click', async () => {
    showOverlay(null);
    await startExplore();
  });

  $('reset-progress')?.addEventListener('click', () => {
    if (!confirm('Reset Realm Quest progress?')) return;
    progress = resetProgress();
    setEffects(progress.flags);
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
  if (!playWanted && mode === 'boot' && els.avatar.classList.contains('hidden') && els.missionPanel.classList.contains('hidden')) showOverlay('welcome');
  return true;
}

wireUi();
const bootParams = new URLSearchParams(location.search);
const shotMode = bootParams.get('shot');
if (shotMode) playWanted = true;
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
if (shotMode) {
  playWanted = true;
  showOverlay(null);
  const loading = $('loading-overlay');
  if (loading) {
    loading.classList.remove('hidden');
    loading.hidden = false;
  }
  const label = $('loading-label');
  if (label) label.textContent = 'Opening the realm';
}
bootPromise = boot().then(async (ok) => {
  if (ok && shotMode) {
    try { await startExploreOnce(); } catch (err) { console.error(err); }
  }
  return ok;
});
