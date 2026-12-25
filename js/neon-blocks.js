(() => {
  const core = window.NeonBlocksCore;
  const boardCanvas = document.getElementById('board');
  const holdCanvas = document.getElementById('hold-canvas');
  const nextStack = document.getElementById('next-stack');
  const stage = document.getElementById('stage');
  const banner = document.getElementById('banner');
  const ui = {
    score: document.getElementById('score-text'),
    lines: document.getElementById('lines-text'),
    level: document.getElementById('level-text'),
    time: document.getElementById('time-text'),
    timeLabel: document.getElementById('time-label'),
    start: document.getElementById('start-overlay'),
    pause: document.getElementById('pause-overlay'),
    over: document.getElementById('over-overlay'),
    overTitle: document.getElementById('over-title'),
    overStats: document.getElementById('over-stats'),
    reward: document.getElementById('reward-note'),
    scores: document.getElementById('high-scores'),
    scoresEnd: document.getElementById('high-scores-end'),
    pauseBtn: document.getElementById('pause-btn')
  };

  const COLORS = {
    I: '#5ef2ff',
    O: '#fde68a',
    T: '#c084fc',
    S: '#4ade80',
    Z: '#fb7185',
    J: '#60a5fa',
    L: '#fb923c'
  };

  const HIGH_KEY = 'neonBlocksHighScores';
  const DAS = 150;
  const ARR = 40;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let game = core.createGame({ mode: 'marathon' });
  let lastTs = 0;
  let raf = 0;
  let particles = [];
  let bannerTimer = 0;
  let awarded = false;
  const keys = new Set();
  const shift = { dir: 0, held: 0, arr: 0 };
  let pointer = null;
  let softHeld = false;

  const nextCanvases = [];
  for (let i = 0; i < core.NEXT_COUNT; i += 1) {
    const canvas = document.createElement('canvas');
    canvas.className = 'mini';
    canvas.width = 120;
    canvas.height = 120;
    canvas.setAttribute('aria-hidden', 'true');
    nextStack.appendChild(canvas);
    nextCanvases.push(canvas);
  }

  function sfx(name) {
    if (window.GameSfx) window.GameSfx.play(name);
  }

  function music(on) {
    if (!window.GameSfx) return;
    if (on && !window.GameSfx.isMuted()) window.GameSfx.startMusic();
    else window.GameSfx.stopMusic();
  }

  function formatTime(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const m = Math.floor(total / 60);
    const s = String(total % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function readScores() {
    try {
      const parsed = JSON.parse(localStorage.getItem(HIGH_KEY) || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function scoresFor(mode) {
    const all = readScores();
    const list = Array.isArray(all[mode]) ? all[mode] : [];
    return list.filter((run) => run && Number.isFinite(run.score)).slice(0, 5);
  }

  function renderScores() {
    const list = scoresFor(game.mode);
    [ui.scores, ui.scoresEnd].forEach((node) => {
      node.replaceChildren();
      if (!list.length) {
        const empty = document.createElement('li');
        empty.textContent = 'No local scores yet.';
        node.appendChild(empty);
        return;
      }
      list.forEach((run, i) => {
        const item = document.createElement('li');
        const extra = game.mode === 'sprint' ? formatTime(run.time || 0) : `${run.lines || 0} lines`;
        item.textContent = `${i + 1}. ${run.score} · ${extra}`;
        node.appendChild(item);
      });
    });
  }

  function recordScore() {
    const all = readScores();
    const list = scoresFor(game.mode);
    list.push({
      score: game.score,
      lines: game.lines,
      time: game.mode === 'ultra' ? 120000 : game.elapsed,
      at: Date.now()
    });
    if (game.mode === 'sprint') list.sort((a, b) => (a.time || 1e12) - (b.time || 1e12) || b.score - a.score);
    else list.sort((a, b) => b.score - a.score || b.lines - a.lines);
    all[game.mode] = list.slice(0, 5);
    localStorage.setItem(HIGH_KEY, JSON.stringify(all));
    renderScores();
  }

  function roundPoints() {
    let n = 0;
    if (game.mode === 'sprint') n = game.lines >= 40 ? 10 : Math.min(9, Math.floor(game.lines / 4));
    else if (game.mode === 'ultra') n = Math.min(10, Math.floor(game.lines / 3));
    else n = Math.min(10, Math.floor(game.lines / 4));
    if (!window.GameLearning) return null;
    const requested = window.GameLearning.pointsForScore(n, 10);
    return window.GameLearning.awardGamePoints(Math.min(requested, 10));
  }

  function showBanner(text) {
    banner.textContent = text;
    banner.classList.add('show');
    bannerTimer = 900;
  }

  function burst(rows) {
    if (reduceMotion || !rows.length) return;
    const box = boardCanvas.getBoundingClientRect();
    const cell = Math.min(box.width / core.COLS, box.height / (core.ROWS - core.HIDDEN));
    const ox = (box.width - cell * core.COLS) / 2;
    const oy = (box.height - cell * (core.ROWS - core.HIDDEN)) / 2;
    rows.forEach((row) => {
      const y = oy + (row - core.HIDDEN) * cell + cell / 2;
      for (let i = 0; i < 10; i += 1) {
        particles.push({
          x: ox + i * cell + cell / 2,
          y,
          vx: (Math.random() - 0.5) * 180,
          vy: (Math.random() - 0.8) * 160,
          life: 1,
          color: COLORS[['I', 'T', 'S', 'L'][i % 4]]
        });
      }
    });
  }

  function resizeCanvas(canvas, cssW, cssH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(cssW));
    const h = Math.max(1, Math.floor(cssH));
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function resizeBoard() {
    const wrap = boardCanvas.parentElement;
    resizeCanvas(boardCanvas, wrap.clientWidth, wrap.clientHeight);
    const holdBox = holdCanvas.getBoundingClientRect();
    resizeCanvas(holdCanvas, holdBox.width || 72, holdBox.width || 72);
    nextCanvases.forEach((canvas) => {
      const box = canvas.getBoundingClientRect();
      const side = Math.max(box.width, box.height, 36);
      resizeCanvas(canvas, side, side);
    });
  }

  function drawCell(ctx, x, y, size, color, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = size * 0.35;
    const pad = Math.max(1, size * 0.08);
    roundRect(ctx, x + pad, y + pad, size - pad * 2, size - pad * 2, Math.max(2, size * 0.16));
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    roundRect(ctx, x + pad + 1, y + pad + 1, (size - pad * 2) * 0.55, (size - pad * 2) * 0.28, 2);
    ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawMini(canvas, type, dim) {
    const ctx = canvas.getContext('2d');
    const w = canvas.clientWidth || 72;
    const h = canvas.clientHeight || w;
    ctx.clearRect(0, 0, w, h);
    if (!type) return;
    const cells = core.SHAPES[type][0];
    const xs = cells.map((c) => c[0]);
    const ys = cells.map((c) => c[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const size = Math.max(8, Math.floor(Math.min(w / (maxX - minX + 1.4), h / (maxY - minY + 1.4))));
    const ox = (w - (maxX - minX + 1) * size) / 2 - minX * size;
    const oy = (h - (maxY - minY + 1) * size) / 2 - minY * size;
    cells.forEach(([x, y]) => drawCell(ctx, ox + x * size, oy + y * size, size, COLORS[type], dim ? 0.35 : 1));
  }

  function drawBoard() {
    const ctx = boardCanvas.getContext('2d');
    const w = boardCanvas.clientWidth;
    const h = boardCanvas.clientHeight;
    ctx.clearRect(0, 0, w, h);
    const vis = core.ROWS - core.HIDDEN;
    const cell = Math.floor(Math.min((w - 6) / core.COLS, (h - 6) / vis));
    const ox = (w - cell * core.COLS) / 2;
    const oy = (h - cell * vis) / 2;

    ctx.fillStyle = 'rgba(2, 12, 16, 0.55)';
    roundRect(ctx, ox - 4, oy - 4, cell * core.COLS + 8, cell * vis + 8, 10);
    ctx.fill();

    ctx.strokeStyle = 'rgba(94, 242, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= core.COLS; x += 1) {
      ctx.beginPath();
      ctx.moveTo(ox + x * cell, oy);
      ctx.lineTo(ox + x * cell, oy + vis * cell);
      ctx.stroke();
    }
    for (let y = 0; y <= vis; y += 1) {
      ctx.beginPath();
      ctx.moveTo(ox, oy + y * cell);
      ctx.lineTo(ox + core.COLS * cell, oy + y * cell);
      ctx.stroke();
    }

    const snap = core.snapshot(game);
    for (let y = core.HIDDEN; y < core.ROWS; y += 1) {
      for (let x = 0; x < core.COLS; x += 1) {
        const type = snap.board[y][x];
        if (!type) continue;
        const flash = snap.pendingClear.includes(y);
        drawCell(ctx, ox + x * cell, oy + (y - core.HIDDEN) * cell, cell, flash ? '#ffffff' : COLORS[type], flash ? 0.95 : 1);
      }
    }

    if (snap.active && (snap.phase === 'playing' || snap.phase === 'paused' || snap.phase === 'clearing')) {
      const ghost = { ...snap.active, y: snap.ghostY };
      core.cellsOf(ghost).forEach(([x, y]) => {
        if (y < core.HIDDEN) return;
        drawCell(ctx, ox + x * cell, oy + (y - core.HIDDEN) * cell, cell, COLORS[snap.active.type], 0.22);
      });
      core.cellsOf(snap.active).forEach(([x, y]) => {
        if (y < core.HIDDEN) return;
        drawCell(ctx, ox + x * cell, oy + (y - core.HIDDEN) * cell, cell, COLORS[snap.active.type], 1);
      });
    }

    particles.forEach((p) => {
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function syncHud() {
    ui.score.textContent = String(game.score);
    ui.lines.textContent = game.mode === 'sprint' ? `${game.lines}/40` : String(game.lines);
    ui.level.textContent = String(game.level);
    if (game.mode === 'ultra') {
      ui.timeLabel.textContent = 'Left';
      ui.time.textContent = formatTime(game.timeLeft);
    } else {
      ui.timeLabel.textContent = 'Time';
      ui.time.textContent = formatTime(game.elapsed);
    }
    drawMini(holdCanvas, game.hold, !game.canHold);
    const queue = game.queue.slice(0, core.NEXT_COUNT);
    nextCanvases.forEach((canvas, i) => drawMini(canvas, queue[i], false));
    ui.pauseBtn.textContent = game.phase === 'paused' ? 'Resume' : 'Pause';
  }

  function setMode(mode) {
    if (game.phase === 'playing' || game.phase === 'clearing') return;
    game = core.createGame({ mode });
    awarded = false;
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mode === mode ? 'true' : 'false');
    });
    ui.start.hidden = false;
    ui.pause.hidden = true;
    ui.over.hidden = true;
    renderScores();
    syncHud();
  }

  function startRun() {
    awarded = false;
    particles = [];
    core.startGame(game);
    ui.start.hidden = true;
    ui.pause.hidden = true;
    ui.over.hidden = true;
    music(true);
    sfx('tap');
    lastTs = 0;
    syncHud();
  }

  function endRun() {
    music(false);
    recordScore();
    const reward = awarded ? null : roundPoints();
    awarded = true;
    ui.over.hidden = false;
    ui.overTitle.textContent = game.won
      ? (game.mode === 'sprint' ? 'Sprint complete' : 'Time is up')
      : 'Well topped out';
    const timeBit = game.mode === 'sprint' ? ` · ${formatTime(game.elapsed)}` : '';
    ui.overStats.textContent = `Score ${game.score} · ${game.lines} lines · Level ${game.level}${timeBit}`;
    ui.reward.textContent = reward && window.GameLearning ? window.GameLearning.rewardSummary(reward) : '';
    sfx(game.won ? 'win' : 'lose');
  }

  function togglePause() {
    if (game.phase === 'playing' || game.phase === 'clearing') {
      core.pause(game);
      ui.pause.hidden = false;
      music(false);
    } else if (game.phase === 'paused') {
      core.resume(game);
      ui.pause.hidden = true;
      music(true);
    }
    syncHud();
  }

  function handleEvent(event) {
    if (!event) return;
    if (event.type === 'clear') {
      burst(game.pendingClear.length ? game.pendingClear : []);
      if (event.lines === 4 || (event.spin && event.lines >= 2)) {
        sfx('quad');
        if (!reduceMotion) {
          stage.classList.remove('shake');
          void stage.offsetWidth;
          stage.classList.add('shake');
        }
      } else if (event.lines) sfx('line');
      else sfx('lock');
      if (event.label) showBanner(event.combo > 0 ? `${event.label} · Combo ${event.combo}` : event.label);
    } else if (event.type === 'lock' || event.type === 'tspin') {
      sfx(event.spin ? 'score' : 'lock');
      if (event.label) showBanner(event.label);
    }
  }

  function loop(ts) {
    raf = requestAnimationFrame(loop);
    const dt = lastTs ? ts - lastTs : 16;
    lastTs = ts;
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) banner.classList.remove('show');
    }
    particles = particles.filter((p) => {
      p.x += p.vx * dt / 1000;
      p.y += p.vy * dt / 1000;
      p.vy += 280 * dt / 1000;
      p.life -= dt / 420;
      return p.life > 0;
    });

    if (game.phase === 'playing') {
      updateShift(dt);
      game.softDropping = softHeld || keys.has('ArrowDown');
    }

    const beforeClear = game.pendingClear.slice();
    const event = core.tick(game, dt);
    if (event && event !== game._seenEvent) {
      game._seenEvent = event;
      if (event.type === 'clear' || event.type === 'lock' || event.type === 'tspin') {
        if (event.type === 'clear') burst(beforeClear);
        handleEvent(event);
      }
    }
    if (game.phase === 'over' && ui.over.hidden) endRun();
    drawBoard();
    syncHud();
  }

  function updateShift(dt) {
    let dir = 0;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) dir -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) dir += 1;
    if (dir !== shift.dir) {
      shift.dir = dir;
      shift.held = 0;
      shift.arr = 0;
      if (dir) {
        if (core.tryMove(game, dir, 0)) sfx('move');
      }
      return;
    }
    if (!dir) return;
    shift.held += dt;
    if (shift.held < DAS) return;
    shift.arr += dt;
    while (shift.arr >= ARR) {
      shift.arr -= ARR;
      core.tryMove(game, dir, 0);
    }
  }

  function onKey(event, down) {
    const code = event.code;
    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space', 'KeyZ', 'KeyX', 'KeyC', 'ShiftLeft', 'ShiftRight', 'KeyP', 'Escape'].includes(code)) {
      event.preventDefault();
    }
    if (!down) {
      keys.delete(code);
      if (code === 'ArrowDown') game.softDropping = false;
      return;
    }
    if (event.repeat && (code === 'ArrowUp' || code === 'KeyZ' || code === 'KeyX' || code === 'Space' || code === 'KeyC')) return;
    keys.add(code);
    if (code === 'KeyP' || code === 'Escape') {
      togglePause();
      return;
    }
    if (game.phase === 'ready' && (code === 'Enter' || code === 'Space')) {
      startRun();
      return;
    }
    if (game.phase !== 'playing') return;
    if (code === 'ArrowUp' || code === 'KeyX') {
      if (core.tryRotate(game, 1)) sfx('rotate');
    } else if (code === 'KeyZ') {
      if (core.tryRotate(game, -1)) sfx('rotate');
    } else if (code === 'Space') {
      core.hardDrop(game);
      sfx('slam');
    } else if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
      if (core.holdPiece(game)) sfx('hold');
    }
  }

  function cellSize() {
    const vis = core.ROWS - core.HIDDEN;
    return Math.min(boardCanvas.clientWidth / core.COLS, boardCanvas.clientHeight / vis);
  }

  boardCanvas.addEventListener('pointerdown', (event) => {
    if (game.phase !== 'playing') return;
    boardCanvas.setPointerCapture(event.pointerId);
    pointer = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      startX: event.clientX,
      startY: event.clientY,
      t: performance.now(),
      moved: 0,
      lastShift: 0,
      soft: false
    };
  });

  boardCanvas.addEventListener('pointermove', (event) => {
    if (!pointer || pointer.id !== event.pointerId || game.phase !== 'playing') return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.moved = Math.max(pointer.moved, Math.hypot(event.clientX - pointer.startX, event.clientY - pointer.startY));
    const cell = cellSize();
    if (Math.abs(event.clientX - pointer.startX) > Math.abs(event.clientY - pointer.startY)) {
      const steps = Math.trunc((event.clientX - pointer.startX) / (cell * 0.72));
      while (pointer.lastShift < steps) {
        core.tryMove(game, 1, 0);
        pointer.lastShift += 1;
      }
      while (pointer.lastShift > steps) {
        core.tryMove(game, -1, 0);
        pointer.lastShift -= 1;
      }
    } else if (event.clientY - pointer.startY > cell * 0.45) {
      pointer.soft = true;
      game.softDropping = true;
      core.tryMove(game, 0, 1);
      pointer.y = event.clientY;
    }
    pointer.x = event.clientX;
    pointer.y = event.clientY;
  });

  function endPointer(event) {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dt = performance.now() - pointer.t;
    const dx = event.clientX - pointer.startX;
    const dy = event.clientY - pointer.startY;
    const dist = Math.hypot(dx, dy);
    game.softDropping = false;
    if (game.phase === 'playing') {
      if (dy > 56 && dt < 220 && Math.abs(dy) > Math.abs(dx) * 1.2) {
        core.hardDrop(game);
        sfx('slam');
      } else if (dist < 14 && dt < 240) {
        if (core.tryRotate(game, 1)) sfx('rotate');
      }
    }
    pointer = null;
  }

  boardCanvas.addEventListener('pointerup', endPointer);
  boardCanvas.addEventListener('pointercancel', endPointer);

  document.getElementById('start-btn').addEventListener('click', startRun);
  document.getElementById('again-btn').addEventListener('click', startRun);
  document.getElementById('resume-btn').addEventListener('click', togglePause);
  document.getElementById('restart-from-pause').addEventListener('click', () => {
    ui.pause.hidden = true;
    startRun();
  });
  ui.pauseBtn.addEventListener('click', () => {
    if (game.phase === 'ready' || game.phase === 'over') return;
    togglePause();
  });
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMode(btn.dataset.mode));
  });

  document.getElementById('btn-hold').addEventListener('click', () => {
    if (game.phase === 'playing' && core.holdPiece(game)) sfx('hold');
  });
  document.getElementById('btn-ccw').addEventListener('click', () => {
    if (game.phase === 'playing' && core.tryRotate(game, -1)) sfx('rotate');
  });
  document.getElementById('btn-cw').addEventListener('click', () => {
    if (game.phase === 'playing' && core.tryRotate(game, 1)) sfx('rotate');
  });
  document.getElementById('btn-hard').addEventListener('click', () => {
    if (game.phase === 'playing') {
      core.hardDrop(game);
      sfx('slam');
    }
  });
  const softBtn = document.getElementById('btn-soft');
  softBtn.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    softHeld = true;
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((name) => {
    softBtn.addEventListener(name, () => { softHeld = false; });
  });

  window.addEventListener('keydown', (event) => onKey(event, true));
  window.addEventListener('keyup', (event) => onKey(event, false));
  window.addEventListener('resize', resizeBoard);
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(() => resizeBoard());
    ro.observe(document.getElementById('stage'));
  }
  document.addEventListener('gesturestart', (event) => event.preventDefault());
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (game.phase === 'playing' || game.phase === 'clearing')) togglePause();
  });
  if (window.GameSfx) {
    window.GameSfx.onMuteChange((muted) => {
      if (muted) music(false);
      else if (game.phase === 'playing') music(true);
    });
  }

  window.__neonBlocks = {
    get game() { return game; },
    startRun,
    setMode
  };

  resizeBoard();
  requestAnimationFrame(() => resizeBoard());
  renderScores();
  syncHud();
  raf = requestAnimationFrame(loop);
})();
