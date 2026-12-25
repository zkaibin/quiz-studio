/**
 * Neon Blocks — falling-block rules (7-bag, SRS kicks, hold, scoring).
 * Browser: window.NeonBlocksCore. Node: module.exports.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.NeonBlocksCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const COLS = 10;
  const ROWS = 22;
  const HIDDEN = 2;
  const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
  const LOCK_DELAY = 500;
  const MAX_LOCK_RESETS = 15;
  const NEXT_COUNT = 5;

  const SHAPES = {
    I: [
      [[0, 1], [1, 1], [2, 1], [3, 1]],
      [[2, 0], [2, 1], [2, 2], [2, 3]],
      [[0, 2], [1, 2], [2, 2], [3, 2]],
      [[1, 0], [1, 1], [1, 2], [1, 3]]
    ],
    O: [
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [2, 1]]
    ],
    T: [
      [[1, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [1, 2]],
      [[1, 0], [0, 1], [1, 1], [1, 2]]
    ],
    S: [
      [[1, 0], [2, 0], [0, 1], [1, 1]],
      [[1, 0], [1, 1], [2, 1], [2, 2]],
      [[1, 1], [2, 1], [0, 2], [1, 2]],
      [[0, 0], [0, 1], [1, 1], [1, 2]]
    ],
    Z: [
      [[0, 0], [1, 0], [1, 1], [2, 1]],
      [[2, 0], [1, 1], [2, 1], [1, 2]],
      [[0, 1], [1, 1], [1, 2], [2, 2]],
      [[1, 0], [0, 1], [1, 1], [0, 2]]
    ],
    J: [
      [[0, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [2, 0], [1, 1], [1, 2]],
      [[0, 1], [1, 1], [2, 1], [2, 2]],
      [[1, 0], [1, 1], [0, 2], [1, 2]]
    ],
    L: [
      [[2, 0], [0, 1], [1, 1], [2, 1]],
      [[1, 0], [1, 1], [1, 2], [2, 2]],
      [[0, 1], [1, 1], [2, 1], [0, 2]],
      [[0, 0], [1, 0], [1, 1], [1, 2]]
    ]
  };

  // SRS kicks stored as [x, yDown]. Guideline tables use y-up, so y is negated.
  const KICKS_JLSTZ = {
    '0>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '1>0': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '1>2': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
    '2>1': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
    '2>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
    '3>2': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '3>0': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
    '0>3': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]]
  };

  const KICKS_I = {
    '0>1': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '1>0': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '1>2': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]],
    '2>1': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '2>3': [[0, 0], [2, 0], [-1, 0], [2, -1], [-1, 2]],
    '3>2': [[0, 0], [-2, 0], [1, 0], [-2, 1], [1, -2]],
    '3>0': [[0, 0], [1, 0], [-2, 0], [1, 2], [-2, -1]],
    '0>3': [[0, 0], [-1, 0], [2, 0], [-1, -2], [2, 1]]
  };

  function emptyBoard() {
    return Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  }

  function cloneBoard(board) {
    return board.map((row) => row.slice());
  }

  function shuffle(list, rng) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function cellsOf(piece) {
    return SHAPES[piece.type][piece.rot].map(([x, y]) => [piece.x + x, piece.y + y]);
  }

  function collides(board, piece) {
    return cellsOf(piece).some(([x, y]) => {
      if (x < 0 || x >= COLS || y >= ROWS) return true;
      if (y < 0) return false;
      return board[y][x] != null;
    });
  }

  function spawnPiece(type) {
    return { type, rot: 0, x: 3, y: 0 };
  }

  function refillQueue(state) {
    while (state.queue.length < NEXT_COUNT + 1) {
      if (!state.bag.length) state.bag = shuffle(TYPES, state.rng);
      state.queue.push(state.bag.pop());
    }
  }

  function gravityMs(level) {
    const lv = Math.max(1, level);
    const seconds = Math.pow(0.8 - (lv - 1) * 0.007, lv - 1);
    return Math.max(16, seconds * 1000);
  }

  function ghostY(board, piece) {
    const ghost = { type: piece.type, rot: piece.rot, x: piece.x, y: piece.y };
    while (!collides(board, { ...ghost, y: ghost.y + 1 })) ghost.y += 1;
    return ghost.y;
  }

  function tCorners(piece) {
    const cx = piece.x + 1;
    const cy = piece.y + 1;
    return [
      [cx - 1, cy - 1],
      [cx + 1, cy - 1],
      [cx - 1, cy + 1],
      [cx + 1, cy + 1]
    ];
  }

  function occupied(board, x, y) {
    if (x < 0 || x >= COLS || y >= ROWS) return true;
    if (y < 0) return false;
    return board[y][x] != null;
  }

  function detectTSpin(board, piece, lastAction, lastKick) {
    if (piece.type !== 'T' || lastAction !== 'rotate') return null;
    const corners = tCorners(piece);
    const filled = corners.map(([x, y]) => occupied(board, x, y));
    const count = filled.filter(Boolean).length;
    if (count < 3) return null;
    const front = {
      0: [0, 1],
      1: [1, 3],
      2: [2, 3],
      3: [0, 2]
    }[piece.rot];
    const frontFilled = front.filter((i) => filled[i]).length;
    if (frontFilled === 2) return 'full';
    if (lastKick >= 4) return 'full';
    return 'mini';
  }

  function findFullRows(board) {
    const rows = [];
    for (let y = 0; y < ROWS; y += 1) {
      if (board[y].every((cell) => cell != null)) rows.push(y);
    }
    return rows;
  }

  function clearRows(board, rows) {
    const keep = board.filter((_, y) => !rows.includes(y));
    while (keep.length < ROWS) keep.unshift(Array(COLS).fill(null));
    return keep;
  }

  function isPerfectClear(board) {
    return board.every((row) => row.every((cell) => cell == null));
  }

  function scoreClear(state, lines, spin, perfect) {
    const level = state.level;
    let base = 0;
    let difficult = false;
    let label = '';

    if (spin === 'full') {
      base = [400, 800, 1200, 1600][lines] || 400;
      difficult = lines > 0;
      label = lines ? `T-Spin ${['', 'Single', 'Double', 'Triple'][lines]}` : 'T-Spin';
    } else if (spin === 'mini') {
      base = [100, 200, 400][lines] || 100;
      difficult = lines > 0;
      label = lines ? `Mini T-Spin ${lines === 1 ? 'Single' : 'Double'}` : 'Mini T-Spin';
    } else if (lines === 1) {
      base = 100;
      label = 'Single';
    } else if (lines === 2) {
      base = 300;
      label = 'Double';
    } else if (lines === 3) {
      base = 500;
      label = 'Triple';
    } else if (lines === 4) {
      base = 800;
      difficult = true;
      label = 'Quad';
    }

    let points = base * level;
    if (difficult && state.backToBack) {
      points = Math.floor(points * 1.5);
      label = `Back-to-Back ${label}`;
    }
    if (lines > 0) {
      state.combo += 1;
      if (state.combo > 0) points += 50 * state.combo * level;
      state.backToBack = difficult;
    } else {
      state.combo = -1;
    }

    if (perfect && lines > 0) {
      const pc = [0, 800, 1200, 1800, 2000][lines] || 2000;
      points += (state.backToBack && lines === 4 ? 3200 : pc) * level;
      label = `${label} · Perfect Clear`;
    }

    state.score += points;
    return { points, label, difficult };
  }

  function lockPiece(state) {
    const piece = state.active;
    cellsOf(piece).forEach(([x, y]) => {
      if (y >= 0 && y < ROWS && x >= 0 && x < COLS) state.board[y][x] = piece.type;
    });
    const spin = detectTSpin(state.board, piece, state.lastAction, state.lastKick);
    const rows = findFullRows(state.board);
    state.pendingClear = rows;
    state.lastSpin = spin;
    state.phase = rows.length ? 'clearing' : 'locking';
    state.clearTimer = rows.length ? 280 : 0;
    state.lockTimer = 0;
    state.lockResets = 0;
    state.canHold = true;
    return { rows, spin };
  }

  function finishClear(state) {
    const lines = state.pendingClear.length;
    const perfect = isPerfectClear(clearRows(state.board, state.pendingClear));
    if (lines) {
      state.board = clearRows(state.board, state.pendingClear);
      state.lines += lines;
    }
    const scored = scoreClear(state, lines, state.lastSpin, perfect && lines > 0);
    state.pendingClear = [];
    if (state.mode === 'marathon') {
      state.level = Math.min(20, 1 + Math.floor(state.lines / 10));
    }
    state.lastEvent = {
      type: lines ? 'clear' : (state.lastSpin ? 'tspin' : 'lock'),
      lines,
      spin: state.lastSpin,
      label: scored.label,
      points: scored.points,
      combo: state.combo,
      perfect: perfect && lines > 0
    };
    if (state.mode === 'sprint' && state.lines >= 40) {
      state.phase = 'over';
      state.won = true;
      return;
    }
    spawnNext(state);
  }

  function spawnNext(state) {
    refillQueue(state);
    const type = state.queue.shift();
    refillQueue(state);
    const piece = spawnPiece(type);
    state.active = piece;
    state.lastAction = 'spawn';
    state.lastKick = 0;
    state.gravityAcc = 0;
    state.lockTimer = 0;
    state.lockResets = 0;
    state.softDropping = false;
    if (collides(state.board, piece)) {
      state.phase = 'over';
      state.won = false;
      state.active = piece;
      return;
    }
    state.phase = 'playing';
  }

  function createGame(options) {
    const opts = options || {};
    const rng = typeof opts.rng === 'function' ? opts.rng : Math.random;
    const mode = opts.mode === 'sprint' || opts.mode === 'ultra' ? opts.mode : 'marathon';
    const state = {
      mode,
      board: emptyBoard(),
      bag: [],
      queue: [],
      rng,
      hold: null,
      canHold: true,
      active: null,
      score: 0,
      lines: 0,
      level: 1,
      combo: -1,
      backToBack: false,
      phase: 'ready',
      won: false,
      elapsed: 0,
      timeLeft: mode === 'ultra' ? 120000 : 0,
      gravityAcc: 0,
      lockTimer: 0,
      lockResets: 0,
      lastAction: 'spawn',
      lastKick: 0,
      lastSpin: null,
      pendingClear: [],
      clearTimer: 0,
      lastEvent: null,
      softDropping: false,
      piecesPlaced: 0
    };
    refillQueue(state);
    return state;
  }

  function startGame(state) {
    const fresh = createGame({ mode: state.mode, rng: state.rng });
    Object.keys(fresh).forEach((key) => {
      state[key] = fresh[key];
    });
    spawnNext(state);
    return state;
  }

  function grounded(state) {
    if (!state.active) return false;
    return collides(state.board, { ...state.active, y: state.active.y + 1 });
  }

  function tryMove(state, dx, dy) {
    if (state.phase !== 'playing' || !state.active) return false;
    const next = { ...state.active, x: state.active.x + dx, y: state.active.y + dy };
    if (collides(state.board, next)) return false;
    state.active = next;
    state.lastAction = dx !== 0 ? 'shift' : 'drop';
    if (grounded(state)) {
      if (state.lockResets < MAX_LOCK_RESETS) {
        state.lockTimer = 0;
        state.lockResets += 1;
      }
    } else {
      state.lockTimer = 0;
    }
    return true;
  }

  function tryRotate(state, dir) {
    if (state.phase !== 'playing' || !state.active) return false;
    const piece = state.active;
    if (piece.type === 'O') {
      state.lastAction = 'rotate';
      state.lastKick = 0;
      return true;
    }
    const from = piece.rot;
    const to = (from + (dir > 0 ? 1 : 3)) % 4;
    const table = piece.type === 'I' ? KICKS_I : KICKS_JLSTZ;
    const kicks = table[`${from}>${to}`] || [[0, 0]];
    for (let i = 0; i < kicks.length; i += 1) {
      const [kx, ky] = kicks[i];
      const next = { type: piece.type, rot: to, x: piece.x + kx, y: piece.y + ky };
      if (!collides(state.board, next)) {
        state.active = next;
        state.lastAction = 'rotate';
        state.lastKick = i;
        if (grounded(state)) {
          if (state.lockResets < MAX_LOCK_RESETS) {
            state.lockTimer = 0;
            state.lockResets += 1;
          }
        } else {
          state.lockTimer = 0;
        }
        return true;
      }
    }
    return false;
  }

  function hardDrop(state) {
    if (state.phase !== 'playing' || !state.active) return 0;
    const dest = ghostY(state.board, state.active);
    const dist = dest - state.active.y;
    state.active = { ...state.active, y: dest };
    state.score += dist * 2;
    state.lastAction = 'drop';
    const result = lockPiece(state);
    state.piecesPlaced += 1;
    if (state.phase === 'locking') finishClear(state);
    return dist;
  }

  function holdPiece(state) {
    if (state.phase !== 'playing' || !state.active || !state.canHold) return false;
    const current = state.active.type;
    if (state.hold) {
      state.active = spawnPiece(state.hold);
      state.hold = current;
    } else {
      state.hold = current;
      spawnNext(state);
    }
    state.canHold = false;
    state.lastAction = 'hold';
    state.lockTimer = 0;
    state.lockResets = 0;
    if (state.active && collides(state.board, state.active)) {
      state.phase = 'over';
      state.won = false;
    }
    return true;
  }

  function tick(state, dt) {
    if (state.phase === 'ready' || state.phase === 'over' || state.phase === 'paused') return state.lastEvent;
    const step = Math.max(0, Math.min(50, dt));
    state.elapsed += step;
    if (state.mode === 'ultra') {
      state.timeLeft = Math.max(0, state.timeLeft - step);
      if (state.timeLeft <= 0) {
        state.phase = 'over';
        state.won = true;
        state.lastEvent = { type: 'time' };
        return state.lastEvent;
      }
    }

    if (state.phase === 'clearing') {
      state.clearTimer -= step;
      if (state.clearTimer <= 0) finishClear(state);
      return state.lastEvent;
    }

    if (state.phase !== 'playing' || !state.active) return state.lastEvent;

    const grav = state.softDropping ? Math.min(40, gravityMs(state.level) / 12) : gravityMs(state.level);
    state.gravityAcc += step;
    while (state.gravityAcc >= grav) {
      state.gravityAcc -= grav;
      if (!tryMove(state, 0, 1)) break;
      if (state.softDropping) state.score += 1;
    }

    if (grounded(state)) {
      state.lockTimer += step;
      if (state.lockTimer >= LOCK_DELAY) {
        lockPiece(state);
        state.piecesPlaced += 1;
        if (state.phase === 'locking') finishClear(state);
      }
    } else {
      state.lockTimer = 0;
    }
    return state.lastEvent;
  }

  function pause(state) {
    if (state.phase === 'playing' || state.phase === 'clearing') {
      state._resume = state.phase;
      state.phase = 'paused';
    }
  }

  function resume(state) {
    if (state.phase === 'paused') state.phase = state._resume || 'playing';
  }

  function snapshot(state) {
    return {
      board: cloneBoard(state.board),
      active: state.active ? { ...state.active } : null,
      ghostY: state.active ? ghostY(state.board, state.active) : 0,
      hold: state.hold,
      queue: state.queue.slice(0, NEXT_COUNT),
      score: state.score,
      lines: state.lines,
      level: state.level,
      combo: state.combo,
      backToBack: state.backToBack,
      phase: state.phase,
      mode: state.mode,
      elapsed: state.elapsed,
      timeLeft: state.timeLeft,
      pendingClear: state.pendingClear.slice(),
      canHold: state.canHold,
      won: state.won
    };
  }

  return {
    COLS,
    ROWS,
    HIDDEN,
    TYPES,
    SHAPES,
    NEXT_COUNT,
    LOCK_DELAY,
    createGame,
    startGame,
    tick,
    tryMove,
    tryRotate,
    hardDrop,
    holdPiece,
    pause,
    resume,
    snapshot,
    cellsOf,
    collides,
    ghostY,
    gravityMs,
    detectTSpin,
    findFullRows
  };
});
