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
  dbg.playerRoot.position.set(pos.x, pos.y, pos.z - 6);
  dbg.explorer.setYaw(0);
});
await page.waitForTimeout(1200);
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
    y: worldPos?.y ?? null
  };
});
console.log('guide', JSON.stringify(guide));
if (!guide.rootVisible || guide.visibleMeshes < 3) {
  throw new Error(`Realm Guide is not a visible character (${JSON.stringify(guide)})`);
}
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

await page.setViewportSize({ width: 427, height: 267 });
await page.waitForTimeout(400);
const layout = await page.evaluate(() => {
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
    && a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
  const goal = box('.waypoint-hud');
  const xp = box('.explore-hud');
  const map = box('.realm-minimap');
  const touch = box('#touch-attack');
  return {
    vw: innerWidth,
    vh: innerHeight,
    goal, xp, map, touch,
    goalXp: overlap(goal, xp),
    mapXp: overlap(map, xp),
    goalMap: overlap(goal, map)
  };
});
console.log('layout427', JSON.stringify(layout));
if (layout.touch?.hidden) throw new Error('touch buttons hidden at 427px for a mouse');
if (layout.goalXp || layout.mapXp || layout.goalMap) {
  throw new Error(`HUD overlap at 427px ${JSON.stringify(layout)}`);
}
await page.screenshot({ path: `${OUT}/live-hud-427.png` });

const realErrors = errors.filter((line) => !/favicon|blob:nodedata|Couldn't load texture/i.test(line));
if (realErrors.length) console.log('console', realErrors.slice(0, 8));
console.log('PLAY_OK');
await browser.close();
