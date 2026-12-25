/**
 * Unit checks for Neon Blocks rules: bag, SRS kicks, hold, line clears.
 */
const assert = require('assert');
const core = require('../js/neon-blocks-core');

function seeded(seed) {
  let s = seed >>> 0;
  return function rng() {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function testBag() {
  const game = core.createGame({ rng: seeded(7) });
  core.startGame(game);
  const seen = [game.active.type, ...game.queue];
  const first = seen.slice(0, 7).sort().join('');
  assert.strictEqual(first, 'IJLOSTZ', 'first bag should contain each piece once');
}

function testMoveAndRotate() {
  const game = core.createGame({ rng: seeded(1) });
  core.startGame(game);
  const startX = game.active.x;
  assert.ok(core.tryMove(game, -1, 0));
  assert.strictEqual(game.active.x, startX - 1);
  const rot = game.active.rot;
  assert.ok(core.tryRotate(game, 1));
  if (game.active.type !== 'O') assert.notStrictEqual(game.active.rot, rot);
}

function testWallKick() {
  const game = core.createGame({ rng: () => 0 });
  core.startGame(game);
  game.active = { type: 'T', rot: 1, x: -1, y: 4 };
  const ok = core.tryRotate(game, 1);
  assert.ok(ok, 'T should kick off the left wall');
  assert.ok(!core.collides(game.board, game.active));
}

function testHoldOnce() {
  const game = core.createGame({ rng: seeded(3) });
  core.startGame(game);
  const first = game.active.type;
  assert.ok(core.holdPiece(game));
  assert.strictEqual(game.hold, first);
  assert.strictEqual(game.canHold, false);
  assert.ok(!core.holdPiece(game), 'hold is once per drop');
}

function testLineClear() {
  const game = core.createGame({ rng: seeded(4) });
  core.startGame(game);
  for (let x = 0; x < 10; x += 1) {
    if (x < 3 || x > 6) game.board[21][x] = 'J';
  }
  game.active = { type: 'I', rot: 0, x: 3, y: 20 };
  core.hardDrop(game);
  assert.ok(game.phase === 'clearing' || game.lines >= 1);
  if (game.phase === 'clearing') {
    for (let i = 0; i < 8; i += 1) core.tick(game, 50);
  }
  assert.ok(game.lines >= 1, 'full row should clear');
}

function testSevenBagUniquenessAcrossBags() {
  const game = core.createGame({ rng: seeded(99) });
  core.startGame(game);
  const order = [];
  for (let i = 0; i < 14; i += 1) {
    order.push(game.active.type);
    core.hardDrop(game);
    if (game.phase === 'clearing') {
      for (let t = 0; t < 8; t += 1) core.tick(game, 50);
    }
    game.board = Array.from({ length: core.ROWS }, () => Array(core.COLS).fill(null));
    if (game.phase === 'over') break;
  }
  const a = order.slice(0, 7).sort().join('');
  const b = order.slice(7, 14).sort().join('');
  assert.strictEqual(a, 'IJLOSTZ');
  assert.strictEqual(b, 'IJLOSTZ');
}

testBag();
testMoveAndRotate();
testWallKick();
testHoldOnce();
testLineClear();
testSevenBagUniquenessAcrossBags();
console.log('neon-blocks-core: all checks passed');
