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
const idleArm = await page.evaluate(() => {
  const dbg = window.__realmDebug;
  dbg.hero.setAnim('idle');
  dbg.hero.animate(0.3, {});
  let upper = null;
  dbg.hero.root.traverse((obj) => { if (obj.name === 'left_upper_arm') upper = obj; });
  const w = upper.quaternion.w;
  const angle = 2 * Math.acos(Math.min(1, Math.abs(w)));
  dbg.explorer.update = () => {};
  const p = dbg.playerRoot.position;
  dbg.camera.position.set(p.x + 2.4, p.y + 1.35, p.z + 2.6);
  dbg.camera.lookAt(p.x, p.y + 1.05, p.z);
  dbg.renderer.render(dbg.scene, dbg.camera);
  return { angle, x: upper.rotation.x };
});
console.log('idleArm', JSON.stringify(idleArm));
if (!(idleArm.angle > 0.6)) throw new Error(`world idle arm is still near the T-pose (${idleArm.angle})`);
await page.screenshot({ path: `${OUT}/after-world-idle.png` });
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
      toast, banner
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
if (layout.goalXp || layout.mapXp || layout.goalMap || layout.mapZoom || layout.lessonXp || layout.talkXp) {
  throw new Error(`HUD overlap at 427px ${JSON.stringify(layout)}`);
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
if (layout640.goalXp || layout640.mapXp || layout640.goalMap || layout640.mapZoom || layout640.lessonXp || layout640.talkXp) {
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
    flags: { tutorialDone: true },
    inventory: []
  }));
});
await zone.goto('http://127.0.0.1:3000/realm-adventure.html?debug=1&hero=vrm&splat=on', { waitUntil: 'domcontentloaded' });
await zone.click('#play-now');
await zone.waitForFunction(() => window.__realmDebug?.hero && window.__realmDebug.world?.markers?.['splat-gate'], null, { timeout: 25000 });
await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const gate = dbg.world.markers['splat-gate'];
  dbg.playerRoot.position.set(gate.position.x, gate.position.y, gate.position.z + 1.2);
});
await zone.keyboard.press('KeyE');
await zone.waitForFunction(() => {
  const group = window.__realmDebug?.scene?.getObjectByName('forest-clearing');
  return group && group.visible;
}, null, { timeout: 40000 });
await zone.waitForTimeout(800);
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
await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  window.__shot = false;
  const relic = dbg.explorer.getWorld().relics.find((item) => !item.userData.taken);
  dbg.playerRoot.position.set(relic.position.x, dbg.explorer.getWorld().groundY(relic.position.x, relic.position.z), relic.position.z + 0.6);
});
await zone.keyboard.press('KeyE');
await zone.waitForTimeout(15000);
const taken = await zone.evaluate(() => window.__realmDebug.explorer.getWorld().relics.filter((item) => item.userData.taken).length);
console.log('collected', taken);
if (taken < 1) throw new Error('could not collect a clearing relic');
await zone.evaluate(() => {
  const dbg = window.__realmDebug;
  const exit = dbg.explorer.getWorld().markers.exit;
  const x = exit.position.x;
  const z = exit.position.z + 0.4;
  dbg.playerRoot.position.set(x, dbg.explorer.getWorld().groundY(x, z), z);
});
await zone.keyboard.press('KeyE');
await zone.waitForTimeout(15000);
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
console.log('PLAY_OK');
await browser.close();
