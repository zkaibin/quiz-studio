(() => {
  const canvas = document.getElementById('arena');
  const ctx = canvas.getContext('2d');
  const ui = {
    health: document.getElementById('health-text'),
    healthBar: document.getElementById('health-bar'),
    wave: document.getElementById('wave-text'),
    level: document.getElementById('level-text'),
    score: document.getElementById('score-text'),
    essence: document.getElementById('essence-text'),
    start: document.getElementById('start-screen'),
    over: document.getElementById('game-over'),
    shop: document.getElementById('shop-screen'),
    shopEssence: document.getElementById('shop-essence'),
    shopOptions: document.getElementById('shop-options'),
    final: document.getElementById('final-stats'),
    endEyebrow: document.getElementById('end-eyebrow'),
    endTitle: document.getElementById('end-title'),
    banner: document.getElementById('wave-banner'),
    saveStatus: document.getElementById('save-status'),
    continueButton: document.getElementById('continue-button'),
    resumeAfterDeath: document.getElementById('resume-after-death')
  };

  const keys = new Set();
  let state = null;
  let lastTime = 0;
  let animationId = 0;
  let touchAim = false;
  let mouse = { x: 0, y: 0, down: false };
  let touchMove = { active: false, x: 0, y: 0 };
  let lastFireSfx = 0;
  const HIGH_SCORE_KEY = 'monsterSiegeHighScores';

  const MAX_LEVEL = 10;
  const WAVES_PER_LEVEL = 3;
  const FINAL_WAVE = MAX_LEVEL * WAVES_PER_LEVEL;
  const BASE_MAX_HEALTH = 100;

  const types = [
    { name: 'crawler', color: '#e85d75', size: 15, speed: 55, hp: 1, damage: 14, points: 10 },
    { name: 'wisp', color: '#a983ff', size: 11, speed: 85, hp: 1, damage: 10, points: 15 },
    { name: 'brute', color: '#ff8c42', size: 24, speed: 32, hp: 3, damage: 28, points: 35 },
    { name: 'spitter', color: '#5ec8ff', size: 14, speed: 42, hp: 2, damage: 12, points: 25, ranged: true }
  ];

  const shopCatalog = [
    { id: 'firerate', name: 'Rapid Cores', desc: 'Faster fire rate', cost: 4, max: 5 },
    { id: 'damage', name: 'Piercing Rounds', desc: '+1 bullet damage', cost: 5, max: 4 },
    { id: 'multishot', name: 'Split Burst', desc: 'Extra side shots', cost: 7, max: 2 },
    { id: 'maxhp', name: 'Vital Lattice', desc: '+25 max vitality', cost: 5, max: 4 },
    { id: 'heal', name: 'Field Med', desc: 'Restore 40 vitality', cost: 3, max: 99 },
    { id: 'dash', name: 'Blink Coil', desc: 'Shorter dash cooldown', cost: 4, max: 3 }
  ];

  const persistence = { ready: null, auth: null, db: null, firestore: null, saved: null };
  const rand = (min, max) => Math.random() * (max - min) + min;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  function playSfx(name) {
    if (window.GameSfx) window.GameSfx.play(name);
  }

  function readHighScores() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HIGH_SCORE_KEY) || '[]');
      return Array.isArray(parsed) ? parsed.filter((run) => run && Number.isFinite(run.score)).slice(0, 5) : [];
    } catch (error) {
      return [];
    }
  }

  function renderHighScores() {
    const runs = readHighScores();
    ['high-scores', 'high-scores-end'].forEach((id) => {
      const list = document.getElementById(id);
      if (!list) return;
      list.replaceChildren();
      runs.forEach((run) => {
        const item = document.createElement('li');
        item.textContent = `${String(run.score).padStart(6, '0')} · Wave ${run.wave} · Level ${run.level}`;
        list.appendChild(item);
      });
    });
  }

  function recordHighScore() {
    if (!state) return;
    const runs = readHighScores();
    runs.push({ score: state.score, wave: state.wave, level: state.level, at: Date.now() });
    runs.sort((a, b) => b.score - a.score || b.wave - a.wave);
    localStorage.setItem(HIGH_SCORE_KEY, JSON.stringify(runs.slice(0, 5)));
    renderHighScores();
  }

  function isBossWave(wave) {
    return wave % 3 === 0;
  }

  function resize() {
    const box = canvas.getBoundingClientRect();
    const dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = box.width * dpr;
    canvas.height = box.height * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (state) {
      state.w = box.width;
      state.h = box.height;
      state.player.x = Math.min(state.player.x, state.w - 30);
      state.player.y = Math.min(state.player.y, state.h - 30);
    }
  }

  function levelForWave(wave) {
    return Math.min(MAX_LEVEL, 1 + Math.floor((wave - 1) / WAVES_PER_LEVEL));
  }

  function difficultyMultiplier() {
    return 1 + (state.level - 1) * 0.12;
  }

  function defaultUpgrades() {
    return { firerate: 0, damage: 0, multishot: 0, maxhp: 0, dash: 0 };
  }

  function maxHealthFor(upgrades) {
    return BASE_MAX_HEALTH + upgrades.maxhp * 25;
  }

  function fireCooldown() {
    return Math.max(0.06, 0.13 - state.upgrades.firerate * 0.015);
  }

  function dashCooldown() {
    return Math.max(0.55, 1.35 - state.upgrades.dash * 0.22);
  }

  function reset(saved = null) {
    const rect = canvas.getBoundingClientRect();
    const wave = saved?.wave || 1;
    const upgrades = { ...defaultUpgrades(), ...(saved?.upgrades || {}) };
    const maxHealth = maxHealthFor(upgrades);
    state = {
      w: rect.width,
      h: rect.height,
      active: true,
      paused: false,
      won: false,
      health: Math.min(saved?.health ?? maxHealth, maxHealth),
      maxHealth,
      wave,
      level: saved?.level || levelForWave(wave),
      score: saved?.score || 0,
      essence: saved?.essence || 0,
      upgrades,
      spawnLeft: 4 + wave * 2,
      spawnTimer: 0.2,
      waveCooldown: 0,
      awaitingShop: false,
      player: {
        x: rect.width / 2,
        y: rect.height / 2,
        r: 13,
        angle: 0,
        fireTimer: 0,
        invulnerable: 0,
        dashTimer: 0,
        dashCd: 0,
        dashVx: 0,
        dashVy: 0
      },
      enemies: [],
      bullets: [],
      enemyShots: [],
      particles: [],
      drops: [],
      shake: 0,
      time: 0,
      telegraph: null,
      bossWave: isBossWave(wave)
    };
    prepareWave();
    updateUi();
    announceWave();
  }

  function prepareWave() {
    state.bossWave = isBossWave(state.wave);
    state.telegraph = null;
    if (state.bossWave) {
      state.spawnLeft = 2 + state.level;
      spawnBoss();
    } else {
      state.spawnLeft = 4 + state.wave * 2 + (state.level - 1);
    }
  }

  function updateUi() {
    if (!state) return;
    ui.health.textContent = `${Math.max(0, Math.ceil(state.health))} / ${state.maxHealth}`;
    ui.healthBar.style.width = `${Math.max(0, (state.health / state.maxHealth) * 100)}%`;
    ui.healthBar.style.background = state.health / state.maxHealth < 0.3 ? '#ff6b5e' : '#d4ff3f';
    ui.wave.textContent = state.wave;
    ui.level.textContent = `${state.level} / ${MAX_LEVEL}`;
    ui.score.textContent = String(state.score).padStart(6, '0');
    ui.essence.textContent = state.essence;
  }

  function announceWave() {
    const titles = {
      1: 'CRAWLERS AT THE GATE',
      2: 'WISPS IN THE DARK'
    };
    ui.banner.textContent = state.bossWave
      ? `BOSS ${state.wave} · WARDEN`
      : `WAVE ${state.wave} · ${titles[state.wave] || (state.level >= 4 ? 'MIXED SIEGE' : 'HOLD THE LINE')}`;
    ui.banner.classList.remove('show');
    void ui.banner.offsetWidth;
    ui.banner.classList.add('show');
  }

  function spawnEnemy() {
    const levelBias = (state.level - 1) * 0.03;
    const roll = Math.random();
    let type;
    if (roll < 0.12 + levelBias) type = types[3];
    else if (roll < 0.28 + levelBias) type = types[2];
    else if (roll < 0.58) type = types[1];
    else type = types[0];

    const scale = difficultyMultiplier();
    const side = Math.floor(rand(0, 4));
    const edge = side % 2 ? rand(20, state.h - 20) : rand(20, state.w - 20);
    const x = side === 0 ? -30 : side === 1 ? state.w + 30 : edge;
    const y = side === 2 ? -30 : side === 3 ? state.h + 30 : edge;
    state.enemies.push({
      ...type,
      speed: type.speed * (1 + (state.level - 1) * 0.08),
      hp: Math.ceil(type.hp * scale),
      damage: type.damage * scale,
      x,
      y,
      maxHp: Math.ceil(type.hp * scale),
      hit: 0,
      shootTimer: rand(0.8, 1.6),
      phase: rand(0, 7),
      skillTimer: rand(1.1, 2.2),
      windup: 0,
      dashLeft: 0
    });
  }

  function spawnBoss() {
    const scale = difficultyMultiplier();
    const hp = Math.ceil((16 + state.level * 3) * scale);
    state.enemies.push({
      name: 'boss',
      color: '#ff6b5e',
      size: 34,
      speed: 28,
      hp,
      maxHp: hp,
      damage: 16 * scale,
      points: 180,
      x: state.w / 2,
      y: 48,
      hit: 0,
      shootTimer: 1.4,
      phase: 0,
      skillTimer: 1.6,
      windup: 0,
      dashLeft: 0,
      pattern: 0
    });
    playSfx('boss');
  }

  function fire() {
    if (state.player.fireTimer > 0) return;
    const p = state.player;
    const damage = 1 + state.upgrades.damage;
    const spread = state.upgrades.multishot;
    for (let i = -spread; i <= spread; i++) {
      const angle = p.angle + i * 0.18;
      state.bullets.push({
        x: p.x + Math.cos(angle) * 20,
        y: p.y + Math.sin(angle) * 20,
        vx: Math.cos(angle) * 650,
        vy: Math.sin(angle) * 650,
        life: 0.75,
        damage
      });
    }
    p.fireTimer = fireCooldown();
    const now = performance.now();
    if (now - lastFireSfx > 90) {
      lastFireSfx = now;
      playSfx('fire');
    }
    for (let i = 0; i < 3; i++) {
      state.particles.push({
        x: p.x + Math.cos(p.angle) * 22,
        y: p.y + Math.sin(p.angle) * 22,
        vx: rand(-30, 30) + Math.cos(p.angle) * rand(40, 90),
        vy: rand(-30, 30) + Math.sin(p.angle) * rand(40, 90),
        life: 0.22,
        color: '#d4ff3f',
        size: rand(1, 3)
      });
    }
  }

  function tryDash() {
    if (!state?.active || state.paused || state.player.dashCd > 0 || state.player.dashTimer > 0) return;
    let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (touchMove.active) {
      dx += touchMove.x;
      dy += touchMove.y;
    }
    if (Math.hypot(dx, dy) < 0.15) {
      dx = Math.cos(state.player.angle);
      dy = Math.sin(state.player.angle);
    }
    const mag = Math.hypot(dx, dy) || 1;
    state.player.dashVx = (dx / mag) * 520;
    state.player.dashVy = (dy / mag) * 520;
    state.player.dashTimer = 0.16;
    state.player.dashCd = dashCooldown();
    state.player.invulnerable = Math.max(state.player.invulnerable, 0.22);
    playSfx('dash');
    for (let i = 0; i < 8; i++) {
      state.particles.push({
        x: state.player.x,
        y: state.player.y,
        vx: rand(-140, 140),
        vy: rand(-140, 140),
        life: 0.28,
        color: '#9fffd7',
        size: rand(2, 4)
      });
    }
  }

  function damagePlayer(amount) {
    if (state.player.invulnerable > 0 || state.player.dashTimer > 0) return;
    // Soften early waves so new players can learn dash + kiting.
    const earlyScale = state.wave <= 2 ? 0.62 : state.wave <= 4 ? 0.8 : 1;
    state.health -= amount * earlyScale;
    state.player.invulnerable = 0.55;
    state.shake = 10;
    playSfx('hurt');
    for (let i = 0; i < 8; i++) {
      state.particles.push({
        x: state.player.x,
        y: state.player.y,
        vx: rand(-100, 100),
        vy: rand(-100, 100),
        life: 0.4,
        color: '#ff6b5e',
        size: rand(2, 5)
      });
    }
    if (state.health <= 0) endGame(false);
  }

  function killEnemy(enemy) {
    state.score += enemy.points;
    state.essence++;
    state.drops.push({ x: enemy.x, y: enemy.y, life: 8, spin: rand(0, 6) });
    playSfx('hit');
    for (let i = 0; i < 10; i++) {
      state.particles.push({
        x: enemy.x,
        y: enemy.y,
        vx: rand(-120, 120),
        vy: rand(-120, 120),
        life: 0.6,
        color: enemy.color,
        size: rand(2, 5)
      });
    }
  }

  function checkpointData() {
    return {
      wave: state.wave,
      level: state.level,
      health: Math.max(1, Math.ceil(state.health)),
      score: state.score,
      essence: state.essence,
      upgrades: { ...state.upgrades }
    };
  }

  async function initPersistence() {
    persistence.ready = (async () => {
      try {
        await import('./firebase-config.js');
        const firestore = await import('https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js');
        persistence.auth = window.FB_AUTH;
        persistence.db = window.FB_DB;
        persistence.firestore = firestore;
        const user = persistence.auth?.currentUser || await new Promise((resolve) => {
          let unsubscribe;
          const timeout = setTimeout(() => {
            if (unsubscribe) unsubscribe();
            resolve(null);
          }, 4000);
          import('https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js').then(({ onAuthStateChanged }) => {
            unsubscribe = onAuthStateChanged(persistence.auth, (value) => {
              clearTimeout(timeout);
              unsubscribe();
              resolve(value);
            });
          });
        });
        if (!user) {
          ui.saveStatus.textContent = 'Sign in to save your run across devices.';
          return;
        }
        const snapshot = await firestore.getDoc(firestore.doc(persistence.db, 'monster_siege_progress', user.uid));
        persistence.saved = snapshot.exists() ? snapshot.data() : null;
        ui.saveStatus.textContent = persistence.saved
          ? `Saved run found: Wave ${persistence.saved.wave}, Level ${persistence.saved.level}.`
          : 'Signed in. Your run will save at each completed wave.';
        ui.continueButton.classList.toggle('hidden', !persistence.saved);
      } catch (error) {
        console.warn('Monster Siege persistence unavailable.', error);
        ui.saveStatus.textContent = 'Offline mode: progress will not be saved.';
      }
    })();
    return persistence.ready;
  }

  async function saveProgress(reason) {
    if (!state || !persistence.ready) return;
    await persistence.ready;
    const user = persistence.auth?.currentUser;
    if (!user || !persistence.firestore) return;
    try {
      const data = { ...checkpointData(), reason, updatedAt: persistence.firestore.serverTimestamp() };
      await persistence.firestore.setDoc(
        persistence.firestore.doc(persistence.db, 'monster_siege_progress', user.uid),
        data
      );
      persistence.saved = { ...checkpointData(), reason };
      ui.saveStatus.textContent = `Progress saved at Wave ${state.wave}, Level ${state.level}.`;
    } catch (error) {
      console.warn('Unable to save Monster Siege progress.', error);
    }
  }

  async function clearSavedProgress() {
    await persistence.ready;
    const user = persistence.auth?.currentUser;
    if (!user || !persistence.firestore) return;
    try {
      await persistence.firestore.deleteDoc(
        persistence.firestore.doc(persistence.db, 'monster_siege_progress', user.uid)
      );
      persistence.saved = null;
      ui.continueButton.classList.add('hidden');
      ui.resumeAfterDeath.classList.add('hidden');
    } catch (error) {
      console.warn('Unable to clear Monster Siege progress.', error);
    }
  }

  function endGame(won) {
    state.active = false;
    state.won = won;
    state.paused = false;
    ui.shop.classList.add('hidden');
    if (won) {
      ui.endEyebrow.textContent = 'NIGHTBROKEN';
      ui.endTitle.textContent = 'The siege is over.';
      ui.final.textContent = `Cleared all ${FINAL_WAVE} waves · Level ${MAX_LEVEL} · ${String(state.score).padStart(6, '0')} points · ${state.essence} essence left`;
      ui.resumeAfterDeath.classList.add('hidden');
      playSfx('win');
      clearSavedProgress();
    } else {
      playSfx('lose');
      ui.endEyebrow.textContent = 'SIGNAL LOST';
      ui.endTitle.textContent = 'They broke the line.';
      ui.final.textContent = `Wave ${state.wave} · Level ${state.level} · ${String(state.score).padStart(6, '0')} points · ${state.essence} essence harvested`;
      ui.resumeAfterDeath.classList.toggle('hidden', !persistence.saved);
    }
    recordHighScore();
    if (window.GameSfx) window.GameSfx.stopMusic();
    ui.over.classList.remove('hidden');
  }

  function openShop() {
    state.paused = true;
    state.awaitingShop = true;
    ui.shopEssence.textContent = `Essence: ${state.essence}`;
    ui.shopOptions.replaceChildren();
    shopCatalog.forEach((item) => {
      const owned = state.upgrades[item.id] || 0;
      const atCap = item.id !== 'heal' && owned >= item.max;
      const canBuy = !atCap && state.essence >= item.cost;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shop-card';
      button.disabled = !canBuy;
      const levelLabel = item.id === 'heal' ? '' : ` · Lv ${owned}/${item.max}`;
      button.innerHTML = `<div><strong>${item.name}${levelLabel}</strong><span>${item.desc}</span></div><div class="price">${item.cost} ✦</div>`;
      button.addEventListener('click', () => buyUpgrade(item.id));
      ui.shopOptions.appendChild(button);
    });
    ui.shop.classList.remove('hidden');
  }

  function buyUpgrade(id) {
    const item = shopCatalog.find((entry) => entry.id === id);
    if (!item || !state.awaitingShop) return;
    const owned = state.upgrades[id] || 0;
    if (id !== 'heal' && owned >= item.max) return;
    if (state.essence < item.cost) return;
    state.essence -= item.cost;
    if (id === 'heal') {
      state.health = Math.min(state.maxHealth, state.health + 40);
    } else {
      state.upgrades[id] = owned + 1;
      if (id === 'maxhp') {
        state.maxHealth = maxHealthFor(state.upgrades);
        state.health = Math.min(state.maxHealth, state.health + 25);
      }
    }
    playSfx('pickup');
    updateUi();
    openShop();
  }

  function closeShopAndContinue() {
    if (!state?.awaitingShop) return;
    state.awaitingShop = false;
    state.paused = false;
    ui.shop.classList.add('hidden');
    state.wave++;
    const previousLevel = state.level;
    state.level = levelForWave(state.wave);
    state.spawnTimer = 0.35;
    state.waveCooldown = 0;
    prepareWave();
    announceWave();
    saveProgress(state.level > previousLevel ? 'level-up' : 'wave');
  }

  function update(dt) {
    const p = state.player;
    const target = touchAim && state.enemies.length
      ? state.enemies.reduce((nearest, enemy) => (distance(enemy, p) < distance(nearest, p) ? enemy : nearest), state.enemies[0])
      : null;
    p.angle = target ? Math.atan2(target.y - p.y, target.x - p.x) : Math.atan2(mouse.y - p.y, mouse.x - p.x);
    p.fireTimer -= dt;
    p.invulnerable -= dt;
    p.dashCd = Math.max(0, p.dashCd - dt);
    state.shake *= 0.9;

    if (mouse.down) fire();

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.x = Math.max(24, Math.min(state.w - 24, p.x + p.dashVx * dt));
      p.y = Math.max(24, Math.min(state.h - 24, p.y + p.dashVy * dt));
    } else {
      let dx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
      let dy = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
      if (touchMove.active) {
        dx += touchMove.x;
        dy += touchMove.y;
      }
      const magnitude = Math.hypot(dx, dy) || 1;
      p.x = Math.max(24, Math.min(state.w - 24, p.x + (dx / magnitude) * 230 * dt));
      p.y = Math.max(24, Math.min(state.h - 24, p.y + (dy / magnitude) * 230 * dt));
    }

    if (state.spawnLeft > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy();
        state.spawnLeft--;
        state.spawnTimer = Math.max(0.11, 0.7 - state.wave * 0.025 - (state.level - 1) * 0.025);
      }
    } else if (!state.enemies.length && !state.enemyShots.length) {
      state.waveCooldown += dt;
      if (state.waveCooldown > 1.0 && !state.awaitingShop) {
        if (state.wave >= FINAL_WAVE) {
          endGame(true);
          return;
        }
        openShop();
      }
    }

    state.bullets.forEach((b) => {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
    });
    state.bullets = state.bullets.filter((b) => b.life > 0 && b.x > -20 && b.x < state.w + 20 && b.y > -20 && b.y < state.h + 20);

    state.enemyShots.forEach((shot) => {
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      shot.life -= dt;
      if (distance(shot, p) < p.r + 5) {
        shot.life = 0;
        damagePlayer(shot.damage);
      }
    });
    state.enemyShots = state.enemyShots.filter((shot) => shot.life > 0 && shot.x > -30 && shot.x < state.w + 30 && shot.y > -30 && shot.y < state.h + 30);

    state.time += dt;
    if (state.telegraph) {
      state.telegraph.life -= dt;
      if (state.telegraph.life <= 0) {
        if (distance(state.telegraph, p) < state.telegraph.r + p.r) damagePlayer(state.telegraph.damage);
        state.telegraph = null;
      }
    }

    state.enemies.forEach((e) => {
      const angle = Math.atan2(p.y - e.y, p.x - e.x);
      e.hit -= dt;
      e.skillTimer -= dt;
      const pace = e.speed * (1 + state.wave * 0.01);

      if (e.name === 'wisp') {
        const strafe = angle + Math.PI / 2;
        e.x += (Math.cos(angle) * 0.55 + Math.cos(strafe) * Math.sin(state.time * 3 + e.phase)) * pace * dt;
        e.y += (Math.sin(angle) * 0.55 + Math.sin(strafe) * Math.sin(state.time * 3 + e.phase)) * pace * dt;
        if (e.skillTimer <= 0 && distance(e, p) > 70) {
          e.skillTimer = rand(2.2, 3.2);
          e.x += Math.cos(angle) * 46;
          e.y += Math.sin(angle) * 46;
        }
      } else if (e.name === 'crawler') {
        if (e.windup > 0) {
          e.windup -= dt;
          if (e.windup <= 0) e.dashLeft = 0.22;
        } else if (e.dashLeft > 0) {
          e.dashLeft -= dt;
          e.x += Math.cos(angle) * 210 * dt;
          e.y += Math.sin(angle) * 210 * dt;
        } else {
          e.x += Math.cos(angle) * pace * dt;
          e.y += Math.sin(angle) * pace * dt;
          if (e.skillTimer <= 0 && distance(e, p) < 160) {
            e.skillTimer = rand(2.0, 2.8);
            e.windup = 0.38;
          }
        }
      } else if (e.name === 'brute' || e.name === 'boss') {
        e.x += Math.cos(angle) * pace * dt;
        e.y += Math.sin(angle) * pace * dt;
        if (e.skillTimer <= 0 && !state.telegraph) {
          e.skillTimer = e.name === 'boss' ? 2.4 : 3.1;
          const radius = e.name === 'boss' ? 78 : 52;
          state.telegraph = {
            x: e.name === 'boss' ? p.x : e.x,
            y: e.name === 'boss' ? p.y : e.y,
            r: radius,
            life: 0.85,
            damage: e.damage * (e.name === 'boss' ? 0.85 : 0.7)
          };
          if (e.name === 'boss') playSfx('boss');
        }
      } else {
        const keepDistance = e.ranged ? distance(e, p) < 180 : false;
        const dir = keepDistance ? -1 : 1;
        e.x += Math.cos(angle) * pace * dir * dt;
        e.y += Math.sin(angle) * pace * dir * dt;
      }

      if (e.ranged || e.name === 'boss') {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && distance(e, p) < 340) {
          e.shootTimer = e.name === 'boss' ? 1.5 : rand(1.3, 2.2);
          const shotAngle = Math.atan2(p.y - e.y, p.x - e.x);
          const shots = e.name === 'boss' || state.level >= 3 ? [-0.22, 0, 0.22] : [0];
          shots.forEach((spread) => {
            state.enemyShots.push({
              x: e.x,
              y: e.y,
              vx: Math.cos(shotAngle + spread) * (e.name === 'boss' ? 180 : 210),
              vy: Math.sin(shotAngle + spread) * (e.name === 'boss' ? 180 : 210),
              life: 2.4,
              damage: e.damage * 0.55,
              kind: e.name === 'boss' ? 'boss' : 'spit'
            });
          });
        }
      }
      e.x = Math.max(-40, Math.min(state.w + 40, e.x));
      e.y = Math.max(-40, Math.min(state.h + 40, e.y));
      if (distance(e, p) < e.size + p.r) damagePlayer(e.damage);
    });

    state.bullets.forEach((b) => {
      state.enemies.forEach((e) => {
        if (distance(b, e) < e.size + 4 && b.life > 0) {
          b.life = 0;
          e.hp -= b.damage || 1;
          e.hit = 0.1;
          if (e.hp <= 0) killEnemy(e);
        }
      });
    });
    state.enemies = state.enemies.filter((e) => e.hp > 0);

    state.drops.forEach((d) => {
      d.life -= dt;
      d.spin += dt * 4;
      if (distance(d, p) < 26) {
        d.life = 0;
        state.health = Math.min(state.maxHealth, state.health + 10);
        playSfx('pickup');
      }
    });
    state.drops = state.drops.filter((d) => d.life > 0);
    state.particles.forEach((x) => {
      x.x += x.vx * dt;
      x.y += x.vy * dt;
      x.life -= dt;
    });
    state.particles = state.particles.filter((x) => x.life > 0).slice(-80);
    updateUi();
  }

  function drawEyes(flash) {
    ctx.fillStyle = flash ? '#fff' : '#101719';
    ctx.beginPath();
    ctx.arc(4, -3, 2.2, 0, Math.PI * 2);
    ctx.arc(4, 3, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEnemySprite(e) {
    const flash = e.hit > 0;
    const bob = Math.sin(state.time * 7 + e.phase) * 2;
    ctx.save();
    ctx.translate(e.x, e.y + bob);
    ctx.scale(e.name === 'boss' ? 1.15 : 1.55, e.name === 'boss' ? 1.15 : 1.55);
    ctx.rotate(Math.atan2(state.player.y - e.y, state.player.x - e.x));
    ctx.fillStyle = flash ? '#fff' : e.color;
    if (e.name === 'crawler') {
      ctx.beginPath();
      ctx.ellipse(0, 2, 16, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(-14, 6, 5, 6);
      ctx.fillRect(6, 6, 5, 6);
      ctx.fillStyle = flash ? '#fff' : '#ffd0d8';
      ctx.beginPath();
      ctx.arc(8, -2, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.name === 'wisp') {
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(12, -2, 0, 14);
      ctx.quadraticCurveTo(-12, -2, 0, -14);
      ctx.fill();
      ctx.globalAlpha = 1;
    } else if (e.name === 'brute') {
      ctx.fillRect(-16, -14, 32, 28);
      ctx.fillStyle = flash ? '#fff' : '#ffd2a8';
      ctx.fillRect(-10, -20, 20, 10);
      ctx.fillStyle = flash ? '#fff' : '#7a3410';
      ctx.fillRect(-18, 8, 8, 10);
      ctx.fillRect(10, 8, 8, 10);
    } else if (e.name === 'boss') {
      ctx.beginPath();
      ctx.moveTo(0, -30);
      ctx.lineTo(28, -8);
      ctx.lineTo(22, 24);
      ctx.lineTo(-22, 24);
      ctx.lineTo(-28, -8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#ffd0c8';
      ctx.fillRect(-12, -16, 24, 12);
      ctx.fillStyle = '#3a1210';
      ctx.fillRect(-16, -34, 8, 10);
      ctx.fillRect(8, -34, 8, 10);
    } else {
      ctx.beginPath();
      ctx.ellipse(0, 0, 13, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = flash ? '#fff' : '#d7f4ff';
      ctx.beginPath();
      ctx.arc(8, 0, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (e.name !== 'brute' && e.name !== 'boss') drawEyes(flash);
    if (e.maxHp > 1) {
      ctx.rotate(-Math.atan2(state.player.y - e.y, state.player.x - e.x));
      ctx.fillStyle = '#172124';
      ctx.fillRect(-e.size, -e.size - 12, e.size * 2, 4);
      ctx.fillStyle = e.name === 'boss' ? '#ff6b5e' : '#ff8c42';
      ctx.fillRect(-e.size, -e.size - 12, e.size * 2 * (e.hp / e.maxHp), 4);
    }
    ctx.restore();
  }

  function draw() {
    const w = state.w;
    const h = state.h;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.translate(rand(-state.shake, state.shake), rand(-state.shake, state.shake));
    ctx.fillStyle = '#0c1719';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(153, 208, 183, .07)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 44) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y < h; y += 44) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (state.telegraph) {
      ctx.strokeStyle = 'rgba(255, 107, 94, .9)';
      ctx.fillStyle = 'rgba(255, 107, 94, .16)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(state.telegraph.x, state.telegraph.y, state.telegraph.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    state.drops.forEach((d) => {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.spin);
      ctx.fillStyle = '#d4ff3f';
      ctx.beginPath();
      ctx.moveTo(0, -8);
      ctx.lineTo(7, 0);
      ctx.lineTo(0, 8);
      ctx.lineTo(-7, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f7ffd0';
      ctx.fillRect(-2, -2, 4, 4);
      ctx.restore();
    });

    state.particles.forEach((x) => {
      ctx.globalAlpha = Math.max(0, x.life * 2);
      ctx.fillStyle = x.color;
      ctx.beginPath();
      ctx.arc(x.x, x.y, x.size, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    state.enemyShots.forEach((shot) => {
      ctx.fillStyle = shot.kind === 'boss' ? '#ff8c42' : '#5ec8ff';
      ctx.beginPath();
      ctx.ellipse(shot.x, shot.y, shot.kind === 'boss' ? 7 : 6, 4, Math.atan2(shot.vy, shot.vx), 0, Math.PI * 2);
      ctx.fill();
    });

    state.bullets.forEach((b) => {
      ctx.strokeStyle = '#f5ffb0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x - b.vx * 0.025, b.y - b.vy * 0.025);
      ctx.stroke();
      ctx.fillStyle = '#fff7b0';
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    });

    state.enemies.forEach(drawEnemySprite);

    const p = state.player;
    const bob = Math.sin(state.time * 8) * 1.6;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.scale(1.45, 1.45);
    ctx.rotate(p.angle);
    ctx.globalAlpha = p.invulnerable > 0 && Math.floor(p.invulnerable * 14) % 2 ? 0.4 : 1;
    ctx.fillStyle = p.dashTimer > 0 ? '#9fffd7' : '#d4ff3f';
    ctx.beginPath();
    ctx.ellipse(0, 2, 11, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4ffd0';
    ctx.beginPath();
    ctx.arc(2, -10, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#163033';
    ctx.fillRect(4, -12, 7, 3);
    ctx.fillStyle = '#1c2b24';
    ctx.fillRect(8, -3, 16, 5);
    ctx.fillStyle = '#d4ff3f';
    ctx.fillRect(20, -2, 6, 3);
    ctx.restore();
    ctx.restore();

    if (p.dashCd > 0) {
      const dashBtn = document.getElementById('touch-dash');
      if (dashBtn) dashBtn.classList.add('cooling');
    } else {
      const dashBtn = document.getElementById('touch-dash');
      if (dashBtn) dashBtn.classList.remove('cooling');
    }
  }

  let fpsFrames = 0;
  let fpsStamp = 0;
  let fpsValue = 0;

  function loop(time) {
    const dt = Math.min(0.033, (time - lastTime) / 1000 || 0);
    lastTime = time;
    fpsFrames += 1;
    if (time - fpsStamp >= 500) {
      fpsValue = Math.round((fpsFrames * 1000) / (time - fpsStamp));
      fpsFrames = 0;
      fpsStamp = time;
    }
    if (!document.hidden && state?.active && !state.paused) update(dt);
    if (state) draw();
    animationId = requestAnimationFrame(loop);
  }

  function start(saved = null) {
    ui.start.classList.add('hidden');
    ui.over.classList.add('hidden');
    ui.shop.classList.add('hidden');
    ui.resumeAfterDeath.classList.add('hidden');
    reset(saved);
    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(loop);
    if (window.GameSfx && !window.GameSfx.isMuted()) window.GameSfx.startMusic();
    saveProgress('start');
  }

  async function startNewRun() {
    if (window.GameSfx) window.GameSfx.unlock();
    await clearSavedProgress();
    start();
  }

  function continueRun() {
    if (window.GameSfx) window.GameSfx.unlock();
    if (persistence.saved) start(persistence.saved);
  }

  function pointerPosition(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
  }

  function setJoystick(event) {
    const stick = document.getElementById('joystick');
    const knob = document.getElementById('joystick-knob');
    const rect = stick.getBoundingClientRect();
    const max = 35;
    const x = event.clientX - (rect.left + rect.width / 2);
    const y = event.clientY - (rect.top + rect.height / 2);
    const length = Math.min(max, Math.hypot(x, y));
    const angle = Math.atan2(y, x);
    touchMove.x = (Math.cos(angle) * length) / max;
    touchMove.y = (Math.sin(angle) * length) / max;
    knob.style.transform = `translate(${touchMove.x * max}px, ${touchMove.y * max}px)`;
    touchMove.active = true;
  }

  function releaseJoystick() {
    touchMove.active = false;
    touchMove.x = 0;
    touchMove.y = 0;
    document.getElementById('joystick-knob').style.transform = '';
  }

  async function toggleFullscreen() {
    const root = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const request = root.requestFullscreen || root.webkitRequestFullscreen;
      if (request) await request.call(root);
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) await exit.call(document);
    }
  }

  function updateFullscreenLabel() {
    const fullscreen = document.fullscreenElement || document.webkitFullscreenElement;
    document.querySelector('#fullscreen-button span').textContent = fullscreen ? 'EXIT FULLSCREEN' : 'FULLSCREEN';
  }

  const joystick = document.getElementById('joystick');
  joystick.addEventListener('pointerdown', (event) => {
    if (event.isPrimary) joystick.setPointerCapture(event.pointerId);
    setJoystick(event);
  });
  joystick.addEventListener('pointermove', (event) => {
    if (touchMove.active) setJoystick(event);
  });
  joystick.addEventListener('pointerup', releaseJoystick);
  joystick.addEventListener('pointercancel', releaseJoystick);

  const touchFire = document.getElementById('touch-fire');
  touchFire.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (event.isPrimary) touchFire.setPointerCapture(event.pointerId);
    touchAim = true;
    mouse.down = true;
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach((name) => {
    touchFire.addEventListener(name, () => {
      touchAim = false;
      mouse.down = false;
    });
  });

  const touchDash = document.getElementById('touch-dash');
  touchDash.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    tryDash();
  });

  document.getElementById('fullscreen-button').addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', updateFullscreenLabel);
  document.addEventListener('webkitfullscreenchange', updateFullscreenLabel);
  document.getElementById('start-button').addEventListener('click', startNewRun);
  ui.continueButton.addEventListener('click', continueRun);
  document.getElementById('restart-button').addEventListener('click', startNewRun);
  ui.resumeAfterDeath.addEventListener('click', continueRun);
  document.getElementById('shop-continue').addEventListener('click', closeShopAndContinue);

  window.addEventListener('resize', resize);
  window.addEventListener('keydown', (event) => {
    keys.add(event.key.toLowerCase());
    const key = event.key.toLowerCase();
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'shift'].includes(key)) {
      event.preventDefault();
    }
    if (key === ' ' || key === 'shift') tryDash();
  });
  window.addEventListener('keyup', (event) => keys.delete(event.key.toLowerCase()));
  canvas.addEventListener('pointermove', pointerPosition);
  canvas.addEventListener('pointerdown', (event) => {
    pointerPosition(event);
    mouse.down = true;
    canvas.setPointerCapture(event.pointerId);
    if (window.GameSfx) window.GameSfx.unlock();
  });
  canvas.addEventListener('pointerup', () => {
    mouse.down = false;
  });

  if (window.GameSfx) {
    window.GameSfx.onMuteChange((muted) => {
      if (!state?.active) return;
      if (muted) window.GameSfx.stopMusic();
      else window.GameSfx.startMusic();
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && window.GameSfx) window.GameSfx.stopMusic();
    else if (state?.active && window.GameSfx && !window.GameSfx.isMuted()) window.GameSfx.startMusic();
  });

  renderHighScores();
  resize();
  initPersistence();
})();
