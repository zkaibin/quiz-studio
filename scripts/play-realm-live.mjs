// Headless Chrome walk of the live Realm Quest page (SwiftShader).
// Run with the dev server on :3000:
//   node scripts/play-realm-live.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('/tmp/pw/node_modules/playwright-core');
import { mkdirSync } from 'node:fs';

const OUT = '/opt/cursor/artifacts';
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: '/usr/local/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage']
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (err) => errors.push(String(err)));
page.on('console', (msg) => {
  if (msg.type() === 'error') errors.push(msg.text());
});

await page.addInitScript(() => {
  localStorage.setItem('realmQuestProgress', JSON.stringify({
    schemaVersion: 1,
    xp: 0,
    completedMissions: [],
    activeMissionId: 'plaza_briefing',
    relics: 0,
    wins: 0,
    avatarId: 'ren_kai',
    flags: {},
    inventory: []
  }));
});

await page.goto('http://127.0.0.1:3000/realm-adventure.html?debug=1&hero=vrm', { waitUntil: 'domcontentloaded' });
await page.click('#play-now');
await page.waitForFunction(() => window.__realmDebug?.hero?.kind === 'vrm', null, { timeout: 25000 });
const fallback = await page.evaluate(() => {
  let visible = 0;
  window.__realmDebug.scene.traverse((obj) => {
    const marked = obj.userData?.fallbackMesh || obj.name === 'hero-fallback' || obj.name === 'hero-placeholder';
    if (marked && obj.visible) visible += 1;
  });
  return visible;
});
console.log('fallbackVisible', fallback);
if (fallback !== 0) throw new Error(`fallback mesh still visible (${fallback})`);

async function readHudGates() {
  return page.evaluate(() => {
    const rect = (el) => {
      if (!el || el.hidden) return null;
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || r.width < 2 || r.height < 2) return null;
      return { l: r.left, t: r.top, r: r.right, b: r.bottom };
    };
    const overlap = (a, b) => !!(a && b && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t);
    const dbg = window.__realmDebug;
    const p = dbg.playerRoot.position;
    const cam = dbg.camera;
    const samples = [
      [p.x, p.y + 0.05, p.z],
      [p.x, p.y + 1.75, p.z],
      [p.x + 0.4, p.y + 0.9, p.z],
      [p.x - 0.4, p.y + 0.9, p.z]
    ];
    let l = Infinity; let t = Infinity; let r = -Infinity; let b = -Infinity;
    for (const [x, y, z] of samples) {
      const v = p.clone();
      v.set(x, y, z);
      v.project(cam);
      if (v.z > 1) continue;
      const sx = (v.x * 0.5 + 0.5) * innerWidth;
      const sy = (-v.y * 0.5 + 0.5) * innerHeight;
      l = Math.min(l, sx); r = Math.max(r, sx);
      t = Math.min(t, sy); b = Math.max(b, sy);
    }
    const hero = { l, t, r, b };
    const pill = rect(document.querySelector('.waypoint-hud'));
    const talk = rect(document.getElementById('interact-prompt'));
    const lesson = rect(document.querySelector('.tutorial-banner'));
    const summary = rect(document.getElementById('hud-mission-summary'));
    const touch = document.getElementById('touch-controls');
    return {
      vw: innerWidth,
      vh: innerHeight,
      pillHero: overlap(pill, hero),
      pillTalk: overlap(pill, talk),
      lessonSummary: overlap(lesson, summary),
      lessonText: document.getElementById('tutorial-body')?.textContent || '',
      touchShown: !!(touch && getComputedStyle(touch).display !== 'none'),
      summaryInside: !!(summary && summary.t >= 0 && summary.b <= innerHeight && summary.l >= 0 && summary.r <= innerWidth)
    };
  });
}

await page.waitForTimeout(400);
const deskHud = await readHudGates();
console.log('gate1280', JSON.stringify(deskHud));
if (deskHud.pillHero || deskHud.pillTalk) throw new Error(`pill covers the hero or the prompt at 1280 ${JSON.stringify(deskHud)}`);
if (deskHud.lessonSummary || !deskHud.summaryInside) throw new Error(`lesson covers the mission at 1280 ${JSON.stringify(deskHud)}`);
await page.screenshot({ path: `${OUT}/phase1-1280-after.png` });

const fogHeld = await page.evaluate(() => {
  const dbg = window.__realmDebug;
  dbg.scene.fog.density = 0.0035;
  dbg.explorer.setFogHold(0.0035);
  const samples = [];
  for (let i = 0; i < 30; i++) {
    dbg.explorer.update(0);
    samples.push(dbg.scene.fog.density);
  }
  dbg.explorer.setFogHold(null);
  dbg.scene.fog.density = 0.012;
  return samples.every((d) => Math.abs(d - 0.0035) < 1e-6);
});
console.log('fogHeld30', fogHeld);
if (!fogHeld) throw new Error('clearing fog density did not hold for 30 frames');

await page.setViewportSize({ width: 390, height: 844 });
await page.waitForFunction(() => {
  const body = document.getElementById('tutorial-body')?.textContent || '';
  const touch = document.getElementById('touch-controls');
  const shown = !!(touch && getComputedStyle(touch).display !== 'none');
  return shown && body.length > 0 && !body.includes('Press W');
}, null, { timeout: 8000 });
const phoneHud = await readHudGates();
console.log('gate390', JSON.stringify(phoneHud));
if (phoneHud.pillHero || phoneHud.pillTalk) throw new Error(`pill covers the hero or the prompt at 390 ${JSON.stringify(phoneHud)}`);
if (!phoneHud.touchShown || phoneHud.lessonText.includes('Press W')) {
  throw new Error(`touch lesson still says Press W ${JSON.stringify(phoneHud)}`);
}
await page.screenshot({ path: `${OUT}/phase1-390-after.png` });
await page.setViewportSize({ width: 1280, height: 800 });
await page.waitForTimeout(300);

const yawBefore = await page.evaluate(() => {
  const dbg = window.__realmDebug;
  const guide = dbg.world.markers.guide.position;
  const p = dbg.playerRoot.position;
  const want = Math.atan2(-(guide.x - p.x), -(guide.z - p.z));
  dbg.explorer.setYaw(want + 2.2);
  window.__vHits = 0;
  window.addEventListener('keydown', (e) => { if (e.code === 'KeyV') window.__vHits += 1; });
  return { want, yaw: dbg.explorer.getYaw() };
});
await page.click('#realm-scene');
await page.keyboard.press('v');
await page.waitForFunction((want) => {
  let diff = window.__realmDebug.explorer.getYaw() - want;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) < 0.45;
}, yawBefore.want, { timeout: 4000 }).catch(async (err) => {
  const info = await page.evaluate(() => ({
    yaw: window.__realmDebug.explorer.getYaw(),
    hits: window.__vHits || 0,
    active: document.activeElement?.id || document.activeElement?.tagName
  }));
  throw new Error(`V did not turn the camera (${JSON.stringify(info)})`);
});
const yawAfter = await page.evaluate((want) => {
  let diff = window.__realmDebug.explorer.getYaw() - want;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return { yaw: window.__realmDebug.explorer.getYaw(), diff, hits: window.__vHits || 0 };
}, yawBefore.want);
console.log('faceKey', JSON.stringify({ yawBefore, yawAfter }));
await page.evaluate(() => {
  window.__realmDebug.explorer.setYaw(window.__realmDebug.explorer.getYaw() + 1.8);
});
const pillHit = await page.evaluate(() => {
  const pill = document.querySelector('.waypoint-hud');
  const r = pill.getBoundingClientRect();
  const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { tag: hit?.id || hit?.className || hit?.tagName || null, onPill: !!(hit && hit.closest('.waypoint-hud')) };
});
console.log('pillHit', JSON.stringify(pillHit));
if (!pillHit.onPill) throw new Error(`goal pill is covered (${JSON.stringify(pillHit)})`);
await page.click('.waypoint-hud');
await page.waitForFunction((want) => {
  let diff = window.__realmDebug.explorer.getYaw() - want;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.abs(diff) < 0.45;
}, yawBefore.want, { timeout: 4000 });
const yawClick = await page.evaluate((want) => {
  let diff = window.__realmDebug.explorer.getYaw() - want;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}, yawBefore.want);
console.log('faceClick', yawClick);

async function shotBehind(which) {
  return page.evaluate((which) => {
    const dbg = window.__realmDebug;
    const hero = which === 'pia'
      ? dbg.world.markers.guide.userData.guideAvatar
      : dbg.hero;
    const head = hero.vrm.humanoid.getRawBoneNode('head');
    const pos = head.getWorldPosition(new dbg.playerRoot.position.constructor());
    const quat = head.getWorldQuaternion(new dbg.playerRoot.quaternion.constructor());
    const face = new dbg.playerRoot.position.constructor(0, 0, 1).applyQuaternion(quat);
    dbg.camera.position.set(pos.x - face.x * 2.5, pos.y + 0.15, pos.z - face.z * 2.5);
    dbg.camera.lookAt(pos.x, pos.y - 0.15, pos.z);
    dbg.renderer.render(dbg.scene, dbg.camera);
    return { x: pos.x, y: pos.y, z: pos.z };
  }, which);
}
async function frameHero(mode) {
  return page.evaluate((mode) => {
    const dbg = window.__realmDebug;
    dbg.explorer.update = () => {};
    dbg.hero.setAnim('idle');
    dbg.hero.setPower(mode === 'dawn');
    if (mode === 'walk') dbg.hero.animate(0.45, { moving: true, moveSpeed: 0.7, horizSpeed: 4 });
    else if (mode === 'punch') {
      dbg.hero.setAnim('punch');
      dbg.hero.animate(0.16, { horizSpeed: 0, moving: false });
    } else if (mode === 'kick') {
      dbg.hero.setAnim('kick');
      dbg.hero.animate(0.24, { horizSpeed: 0, moving: false });
    } else dbg.hero.animate(0.25, { horizSpeed: 0, moving: false });
    const p = dbg.playerRoot.position;
    const cams = {
      'idle-front': [0.1, 1.2, 3.2],
      'idle-side': [3.0, 1.15, 0.35],
      walk: [2.7, 1.15, 1.1],
      punch: [3.1, 1.2, 0.55],
      kick: [3.1, 1.05, 0.7],
      dawn: [2.3, 1.25, 2.4]
    };
    const cam = cams[mode];
    dbg.camera.position.set(p.x + cam[0], p.y + cam[1], p.z + cam[2]);
    dbg.camera.lookAt(p.x, p.y + 0.95, p.z);
    dbg.renderer.render(dbg.scene, dbg.camera);
    let upper = null;
    dbg.hero.root.traverse((obj) => { if (obj.name === 'left_upper_arm') upper = obj; });
    const shell = dbg.hero.root.getObjectByName('ren-aura-shell');
    const angle = upper ? 2 * Math.acos(Math.min(1, Math.abs(upper.quaternion.w))) : 0;
    return { angle, opacity: shell?.material?.opacity ?? 0 };
  }, mode);
}
const idleFront = await frameHero('idle-front');
console.log('idleFront', JSON.stringify(idleFront));
if (!(idleFront.angle > 0.6)) throw new Error(`world idle arm is still near the T-pose (${idleFront.angle})`);
await page.screenshot({ path: `${OUT}/idle-front.png` });
await frameHero('idle-side');
await page.screenshot({ path: `${OUT}/idle-side.png` });
await shotBehind('ren');
await page.screenshot({ path: `${OUT}/behind-ren-kai.png` });
await frameHero('walk');
await page.screenshot({ path: `${OUT}/mid-walk.png` });
await frameHero('punch');
await page.screenshot({ path: `${OUT}/pose-punch.png` });
await frameHero('kick');
await page.screenshot({ path: `${OUT}/pose-kick.png` });
const dawn = await frameHero('dawn');
console.log('dawn', JSON.stringify(dawn));
if (!(dawn.opacity > 0.08 && dawn.opacity < 0.45)) throw new Error(`dawn rim opacity ${dawn.opacity}`);
await page.screenshot({ path: `${OUT}/dawn-aura.png` });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.click('#play-now');
await page.waitForFunction(() => window.__realmDebug?.hero?.kind === 'vrm', null, { timeout: 25000 });

async function step() {
  return page.evaluate(() => {
    const flags = JSON.parse(localStorage.getItem('realmQuestProgress') || '{}').flags || {};
    const dummy = window.__realmDebug?.world?.trainingDummy;
    const p = window.__realmDebug?.playerRoot?.position;
    const dist = dummy && p ? Math.hypot(dummy.position.x - p.x, dummy.position.z - p.z) : null;
    return {
      step: flags.tutorialStep || 'walk',
      visible: !!dummy?.visible,
      dist,
      rotX: dummy?.rotation?.x ?? null,
      y: p?.y
    };
  });
}

await page.keyboard.down('KeyW');
const walkDeadline = Date.now() + 12000;
while (Date.now() < walkDeadline && (await step()).step === 'walk') {
  await page.waitForTimeout(200);
}
await page.keyboard.up('KeyW');

await page.keyboard.down('Shift');
await page.keyboard.down('KeyW');
const runDeadline = Date.now() + 4000;
while (Date.now() < runDeadline && (await step()).step === 'run') {
  await page.waitForTimeout(150);
}
await page.keyboard.up('KeyW');
await page.keyboard.up('Shift');

await page.keyboard.press('Space');
await page.waitForTimeout(400);

await page.keyboard.down('Space');
await page.keyboard.down('KeyW');
const flyDeadline = Date.now() + 8000;
while (Date.now() < flyDeadline && !['dummy', 'done'].includes((await step()).step)) {
  await page.waitForTimeout(200);
}
await page.keyboard.up('KeyW');
await page.keyboard.up('Space');
await page.waitForTimeout(600);

const dummy = await step();
console.log('dummy', JSON.stringify(dummy));
if (dummy.step !== 'dummy') throw new Error(`tutorial did not reach the dummy (at ${dummy.step})`);
if (!dummy.visible) throw new Error('training dummy is not visible after steps 1-4');
if (!(dummy.dist <= 4)) throw new Error(`dummy is ${dummy.dist} U from the player`);
if (Math.abs(dummy.rotX) > 0.2) throw new Error(`dummy is tipped (rotX ${dummy.rotX})`);
await page.screenshot({ path: `${OUT}/live-dummy-after-steps.png` });

const hitFeel = await page.evaluate(() => {
  const dbg = window.__realmDebug;
  const dummy = dbg.world.trainingDummy;
  const p = dbg.playerRoot.position;
  const y = dbg.world.groundY(p.x, p.z - 1.2);
  dummy.position.set(p.x, y, p.z - 1.2);
  dummy.userData.hits = 0;
  dummy.visible = true;
  dbg.explorer.noteFrame(16);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', key: 'j', bubbles: true }));
  for (let i = 0; i < 20 && !(dummy.userData.hits > 0); i++) dbg.explorer.update(1 / 60);
  const before = dbg.camera.position.clone();
  dbg.explorer.update(0);
  const dist = Math.max(1.5, dbg.camera.position.distanceTo(dbg.playerRoot.position));
  const worldPerPx = (2 * dist * Math.tan((dbg.camera.fov * Math.PI / 180) / 2)) / innerHeight;
  const pop = document.querySelector('.hit-pop');
  return {
    hits: dummy.userData.hits || 0,
    text: pop?.textContent || '',
    px: dbg.camera.position.distanceTo(before) / worldPerPx
  };
});
await page.waitForTimeout(200);
const hitLater = await page.evaluate(() => {
  const pop = document.querySelector('.hit-pop');
  if (!pop) return null;
  return { text: pop.textContent, opacity: Number(getComputedStyle(pop).opacity) };
});
console.log('hitFeel', JSON.stringify({ hitFeel, hitLater }));
if (!(hitFeel.hits >= 1) || !hitLater || !hitLater.text || !(hitLater.opacity > 0.2)) {
  throw new Error(`damage text missing 200 ms after a hit ${JSON.stringify({ hitFeel, hitLater })}`);
}
if (hitFeel.px > 8) throw new Error(`camera moved ${hitFeel.px.toFixed(1)} px during the hit`);

const miss = await page.evaluate(() => {
  const dbg = window.__realmDebug;
  const dummy = dbg.world.trainingDummy;
  for (let i = 0; i < 24; i++) dbg.explorer.update(1 / 60);
  dummy.position.set(dummy.position.x + 30, dummy.position.y, dummy.position.z);
  document.querySelectorAll('.hit-pop').forEach((el) => el.remove());
  const before = dbg.hitStopLeft;
  dbg.explorer.noteFrame(16);
  window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j', bubbles: true }));
  window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', key: 'j', bubbles: true }));
  for (let i = 0; i < 20; i++) dbg.explorer.update(1 / 60);
  return {
    text: document.querySelector('.hit-pop')?.textContent || '',
    before,
    stop: dbg.hitStopLeft
  };
});
console.log('missFeel', JSON.stringify(miss));
if (miss.text || miss.stop > miss.before + 0.001) throw new Error(`a miss showed feedback ${JSON.stringify(miss)}`);

await page.evaluate(() => {
  const dbg = window.__realmDebug;
  const guide = dbg.world.markers.guide;
  const pos = new dbg.playerRoot.position.constructor();
  guide.getWorldPosition(pos);
  dbg.playerRoot.position.set(pos.x, dbg.world.groundY?.(pos.x, pos.z - 6) || pos.y, pos.z - 6);
  dbg.explorer.setYaw(Math.PI);
});
await page.waitForFunction(() => window.__realmDebug?.world?.markers?.guide?.userData?.guideAvatar?.kind === 'vrm', null, { timeout: 15000 });
await page.waitForTimeout(400);
const guide = await page.evaluate(() => {
  const marker = window.__realmDebug.world.markers.guide;
  const avatar = marker.userData.guideAvatar;
  let visibleMeshes = 0;
  avatar?.root?.traverse((obj) => {
    if (obj.isMesh && obj.visible) visibleMeshes += 1;
  });
  const box = new window.__realmDebug.camera.constructor === Function ? null : null;
  const worldPos = avatar?.root?.getWorldPosition(window.__realmDebug.playerRoot.position.clone());
  return {
    kind: avatar?.kind || null,
    rootVisible: avatar?.root?.visible !== false,
    visibleMeshes,
    y: worldPos?.y ?? null,
    ground: marker.position.y
  };
});
console.log('guide', JSON.stringify(guide));
if (!guide.rootVisible || guide.visibleMeshes < 3 || guide.kind !== 'vrm') {
  throw new Error(`Realm Guide is not a visible character (${JSON.stringify(guide)})`);
}
if (!(guide.y > guide.ground - 0.05)) {
  throw new Error(`Realm Guide is under the ground (${JSON.stringify(guide)})`);
}
await page.evaluate(() => {
  const dbg = window.__realmDebug;
  const pia = dbg.world.markers.guide.userData.guideAvatar;
  window.__realmHoldShot = true;
  if (dbg.world.trainingDummy) dbg.world.trainingDummy.visible = false;
  const p = pia.root.getWorldPosition(dbg.playerRoot.position.clone());
  dbg.explorer.update = () => {};
  dbg.camera.position.set(p.x + 1.6, p.y + 1.35, p.z + 2.8);
  dbg.camera.lookAt(p.x, p.y + 0.85, p.z);
  dbg.renderer.render(dbg.scene, dbg.camera);
});
await page.screenshot({ path: `${OUT}/live-guide-pia.png` });
await shotBehind('pia');
await page.screenshot({ path: `${OUT}/behind-pia.png` });

await page.evaluate(() => {
  const dbg = window.__realmDebug;
  dbg.explorer.update = () => {};
  const p = dbg.playerRoot.position;
  dbg.camera.position.set(p.x + 1.1, p.y + 1.55, p.z + 2.2);
  dbg.camera.lookAt(p.x, p.y + 1.2, p.z);
  dbg.renderer.render(dbg.scene, dbg.camera);
});
await page.screenshot({ path: `${OUT}/live-ren-kai-swiftshader.png` });

async function readLayout() {
  return page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        t: r.top, l: r.left, b: r.bottom, r: r.right,
        hidden: el.hidden || style.display === 'none' || style.visibility === 'hidden'
      };
    };
    const overlap = (a, b) => a && b && !a.hidden && !b.hidden
      && a.l < b.r - 1 && a.r > b.l + 1 && a.t < b.b - 1 && a.b > b.t + 1;
    const goal = box('.waypoint-hud');
    const xp = box('.explore-hud');
    const map = box('.realm-minimap');
    const zoom = box('.zoom-controls');
    const touch = box('#touch-attack');
    const lesson = box('.tutorial-banner');
    const talk = box('#interact-prompt');
    const games = box('.back-link');
    const name = document.querySelector('#waypoint-name');
    const summary = document.querySelector('#hud-mission-summary');
    const xpText = document.querySelector('#hud-xp-text');
    const card = document.querySelector('.explore-hud')?.getBoundingClientRect();
    const xpBox = document.querySelector('.xp-wrap')?.getBoundingClientRect();
    const summaryBox = summary?.getBoundingClientRect();
    const toast = getComputedStyle(document.querySelector('#toast')).zIndex;
    const banner = getComputedStyle(document.querySelector('.tutorial-banner')).zIndex;
    return {
      vw: innerWidth,
      vh: innerHeight,
      goal, xp, map, zoom, touch,
      goalXp: overlap(goal, xp),
      mapXp: overlap(map, xp),
      goalMap: overlap(goal, map),
      mapZoom: overlap(map, zoom),
      lessonXp: overlap(lesson, xp),
      talkXp: overlap(talk, xp),
      gamesMap: overlap(games, map),
      toast, banner,
      name: name?.textContent || '',
      nameCut: !!(name && name.scrollWidth > name.clientWidth + 2),
      summary: summary?.textContent || '',
      xpText: xpText?.textContent || '',
      xpInCard: !!(card && xpBox && xpBox.bottom <= card.bottom + 1 && xpBox.top >= card.top - 1),
      summaryInCard: !!(card && summaryBox && summaryBox.bottom <= card.bottom + 1 && summaryBox.bottom <= innerHeight + 1)
    };
  });
}
await page.setViewportSize({ width: 427, height: 267 });
await page.waitForTimeout(400);
const layout = await readLayout();
console.log('layout427', JSON.stringify(layout));
if (layout.touch?.hidden || layout.touch.t < 0 || layout.touch.b > layout.vh + 1) {
  throw new Error(`touch buttons off-screen at 427px ${JSON.stringify(layout.touch)}`);
}
if (layout.goalXp || layout.mapXp || layout.goalMap || layout.mapZoom || layout.lessonXp || layout.talkXp || layout.gamesMap) {
  throw new Error(`HUD overlap at 427px ${JSON.stringify(layout)}`);
}
if (layout.nameCut || !layout.xpInCard || !layout.summaryInCard) {
  throw new Error(`HUD text clipped at 427px ${JSON.stringify(layout)}`);
}
if (Number(layout.toast) <= Number(layout.banner)) {
  throw new Error(`toast z-index ${layout.toast} is not above the tutorial banner ${layout.banner}`);
}
await page.screenshot({ path: `${OUT}/after-hud-300.png` });
await page.setViewportSize({ width: 640, height: 360 });
await page.waitForTimeout(300);
const layout640 = await readLayout();
console.log('layout640', JSON.stringify(layout640));
if (layout640.touch?.hidden || layout640.touch.t < 0 || layout640.touch.b > layout640.vh + 1) {
  throw new Error(`touch buttons off-screen at 640px ${JSON.stringify(layout640.touch)}`);
}
if (layout640.goalXp || layout640.mapXp || layout640.goalMap || layout640.mapZoom || layout640.lessonXp || layout640.talkXp || layout640.gamesMap) {
  throw new Error(`HUD overlap at 640px ${JSON.stringify(layout640)}`);
}

const realErrors = errors.filter((line) => !/favicon|blob:nodedata|Couldn't load texture/i.test(line));
if (realErrors.length) console.log('console', realErrors.slice(0, 8));

await page.goto('about:blank');
const zone = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const zoneErrors = [];
zone.on('pageerror', (err) => zoneErrors.push(String(err)));
await zone.addInitScript(() => {
  localStorage.setItem('realmQuestProgress', JSON.stringify({
    schemaVersion: 1,
    xp: 40,
    completedMissions: ['plaza_briefing'],
    activeMissionId: 'forest_relics',
    relics: 0,
    wins: 1,
    avatarId: 'ren_kai',
    flags: {},
    inventory: []
  }));
});
await zone.goto('http://127.0.0.1:3000/realm-adventure.html?debug=1&hero=vrm&splat=on&zone=forest', { waitUntil: 'domcontentloaded' });
await zone.waitForFunction(() => {
  const welcome = document.getElementById('welcome');
  const open = welcome && !welcome.classList.contains('hidden');
  return window.__realmDebug?.inClearing || open;
}, null, { timeout: 30000 });
const welcomeOpen = await zone.evaluate(() => {
  const welcome = document.getElementById('welcome');
  return !!(welcome && !welcome.classList.contains('hidden'));
});
if (welcomeOpen) await zone.click('#play-now');
await zone.waitForFunction(() => {
  const group = window.__realmDebug?.scene?.getObjectByName('forest-clearing');
  const pill = document.querySelector('.waypoint-hud');
  return window.__realmDebug?.inClearing && group?.visible && pill && !pill.hidden;
}, null, { timeout: 45000 });
await zone.waitForTimeout(2800);
const lessonHidden = await zone.evaluate(() => {
  const banner = document.getElementById('tutorial');
  return !banner || banner.hidden || banner.classList.contains('hidden');
});
if (!lessonHidden) throw new Error('the lesson banner stays up inside the clearing');
await zone.screenshot({ path: `${OUT}/live-forest-first.png` });
const perf = await zone.evaluate(async () => {
  const dbg = window.__realmDebug;
  const samples = [];
  let last = performance.now();
  await new Promise((resolve) => {
    const step = (now) => {
      samples.push(now - last);
      last = now;
      if (samples.length < 12) requestAnimationFrame(step);
      else resolve();
    };
    requestAnimationFrame(step);
  });
  samples.sort((a, b) => a - b);
  const mid = samples[Math.floor(samples.length / 2)];
  const original = dbg.explorer.update.bind(dbg.explorer);
  dbg.explorer.update = (dt) => {
    const input = original(dt);
    if (window.__shot) {
      const p = dbg.playerRoot.position;
      dbg.camera.position.set(p.x + 2.4, p.y + 1.7, p.z + 2.6);
      dbg.camera.lookAt(p.x, p.y + 1.05, p.z);
    }
    return input;
  };
  const relic = dbg.explorer.getWorld().relics[0];
  dbg.playerRoot.position.set(relic.position.x, relic.position.y - 0.7, relic.position.z + 0.8);
  window.__shot = true;
  return { medianMs: mid, frames: samples.length };
});
console.log('splatFrame', JSON.stringify(perf));
await zone.waitForTimeout(250);
await zone.screenshot({ path: `${OUT}/live-forest-clearing.png` });
await zone.evaluate(() => { window.__shot = false; });
for (let n = 0; n < 3; n++) {
  const before = await zone.evaluate(() => {
    const dbg = window.__realmDebug;
    const relic = dbg.explorer.getWorld().relics.find((item) => !item.userData.taken);
    if (!relic) return null;
    const y = dbg.explorer.getWorld().groundY(relic.position.x, relic.position.z);
    dbg.playerRoot.position.set(relic.position.x, y, relic.position.z + 0.45);
    return dbg.explorer.getWorld().relics.filter((item) => item.userData.taken).length;
  });
  if (before == null) break;
  await zone.waitForFunction((need) => {
    const taken = window.__realmDebug.explorer.getWorld().relics.filter((item) => item.userData.taken).length;
    return taken > need;
  }, before, { timeout: 12000 });
}
const picked = await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const group = dbg.scene.getObjectByName('forest-clearing');
  const taken = dbg.explorer.getWorld().relics.filter((item) => item.userData.taken).length;
  const pill = document.querySelector('#waypoint-dist')?.textContent || '';
  return { taken, stillInside: !!group?.visible, pill };
});
console.log('picked', JSON.stringify(picked));
if (picked.taken < 3 || !picked.stillInside) {
  throw new Error(`relic touch should collect all three without leaving (${JSON.stringify(picked)})`);
}
if (!/\d+\s*u\s*·/.test(picked.pill)) {
  throw new Error(`exit pill has no distance or direction (${picked.pill})`);
}
await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const exit = dbg.explorer.getWorld().markers.exit;
  const dx = exit.position.x - dbg.playerRoot.position.x;
  const dz = exit.position.z - dbg.playerRoot.position.z;
  const len = Math.hypot(dx, dz) || 1;
  const x = exit.position.x - (dx / len) * 4.5;
  const z = exit.position.z - (dz / len) * 4.5;
  dbg.playerRoot.position.set(x, dbg.explorer.getWorld().groundY(x, z), z);
  dbg.camera.position.set(exit.position.x + 3.2, exit.position.y + 2.4, exit.position.z + 3.2);
  dbg.camera.lookAt(exit.position.x, exit.position.y + 2.2, exit.position.z);
  dbg.renderer.render(dbg.scene, dbg.camera);
});
await zone.screenshot({ path: `${OUT}/live-exit-beacon.png` });
await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const exit = dbg.explorer.getWorld().markers.exit;
  dbg.playerRoot.position.set(exit.position.x, dbg.explorer.getWorld().groundY(exit.position.x, exit.position.z), exit.position.z);
});
await zone.waitForFunction(() => window.__realmDebug?.inClearing === false, null, { timeout: 12000 });
const back = await zone.evaluate(() => {
  const group = window.__realmDebug.scene.getObjectByName('forest-clearing');
  return {
    clearing: !!group?.visible,
    terra: window.__realmDebug.world.root.visible,
    toast: document.getElementById('toast')?.textContent || ''
  };
});
console.log('exit', JSON.stringify(back));
if (back.clearing || !back.terra) throw new Error(`exit portal did not return (${back.toast})`);
if (zoneErrors.length) console.log('zoneErrors', zoneErrors.slice(0, 6));

await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const y = dbg.world.groundY(14, 32);
  dbg.playerRoot.position.set(14, y, 32);
  dbg.explorer.setYaw(0);
});
await zone.keyboard.press('KeyE');
await zone.waitForFunction(() => {
  const foe = window.__battleDebug?.measure?.().p2;
  return foe && foe.inScene && foe.visible && foe.meshes > 0 && foe.kind === 'vrm';
}, null, { timeout: 20000 });
await zone.waitForTimeout(400);
const duel = await zone.evaluate(() => {
  const p1 = window.__battleDebug.p1;
  const p2 = window.__battleDebug.p2;
  p1.x = -0.8;
  p2.x = 0.8;
  p1.vx = 0;
  p2.vx = 0;
  p1.facing = 1;
  p2.facing = -1;
  const mixer = p2.model.root.userData.mixer;
  const t0 = mixer?.time || 0;
  p2.model.animate?.(0.05, { moving: true, moveSpeed: 0.4 });
  return {
    snap: window.__battleDebug.measure(),
    hp: p2.hp,
    advanced: (mixer?.time || 0) > t0
  };
});
await zone.keyboard.down('KeyJ');
await zone.waitForTimeout(700);
await zone.keyboard.up('KeyJ');
const afterPunch = await zone.evaluate(() => window.__battleDebug.p2.hp);
console.log('duel', JSON.stringify({ ...duel.snap, advanced: duel.advanced, hp: duel.hp, afterPunch }));
const foe = duel.snap.p2;
if (!foe.inScene || !foe.visible || !foe.inFrustum || foe.screenW < 1 || foe.screenH < 1) {
  throw new Error(`opponent is not on screen ${JSON.stringify(foe)}`);
}
if (!duel.snap.p1.inFrustum) throw new Error('player is not on screen in the duel');
if (!duel.advanced) throw new Error('opponent animation did not advance');
if (!(afterPunch < duel.hp)) throw new Error(`punch did not land (${afterPunch} of ${duel.hp})`);
await zone.screenshot({ path: `${OUT}/duel-after.png` });

console.log('PLAY_OK');
await browser.close();
